/**
 * GET /api/dashboard/top-routes?limit=N → TopRoute[]
 * Default limit 10, capped at 50. Includes `avg_ratio` (actual vs cabin-agnostic
 * typical baseline) per route — null when no typical observations available.
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, shouldUseMockData } from '@/lib/snowflake';
import { fixtureAggregations } from '@/lib/mocks/fixture-helpers';
import type { TopRoute } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type ViewRow = {
  ORIGIN: string;
  DESTINATION: string;
  FLIGHTS: number | string;
  TOTAL_KG: number | string;
  PCT_OF_TOTAL: number | string;
  AVG_RATIO: number | string | null;
};

function parseLimit(raw: string | null): number {
  const n = raw == null ? 10 : Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n <= 0) return 10;
  return Math.min(n, 50);
}

export async function GET(req: NextRequest) {
  const limit = parseLimit(req.nextUrl.searchParams.get('limit'));

  if (shouldUseMockData()) {
    const body: TopRoute[] = fixtureAggregations.topRoutes(limit);
    return NextResponse.json(body);
  }

  try {
    const rows = await query<ViewRow>(
      `SELECT tr.origin AS ORIGIN,
              tr.destination AS DESTINATION,
              tr.flights AS FLIGHTS,
              tr.total_kg AS TOTAL_KG,
              tr.pct_of_total AS PCT_OF_TOTAL,
              rd.avg_ratio AS AVG_RATIO
         FROM V_TOP_ROUTES tr
         LEFT JOIN V_ROUTE_DELTAS rd
           ON rd.origin = tr.origin
          AND rd.destination = tr.destination
        ORDER BY tr.total_kg DESC
        LIMIT ?`,
      [limit],
    );
    const body: TopRoute[] = rows.map((r) => ({
      origin: r.ORIGIN,
      destination: r.DESTINATION,
      flights: Number(r.FLIGHTS),
      total_kg: Number(r.TOTAL_KG),
      pct_of_total: Number(r.PCT_OF_TOTAL),
      avg_ratio: r.AVG_RATIO == null ? null : Number(r.AVG_RATIO),
    }));
    return NextResponse.json(body);
  } catch {
    // Fallback: V_ROUTE_DELTAS missing. Compute inline.
    try {
      const rows = await query<ViewRow>(
        `WITH totals AS (
           SELECT SUM(emissions_kg_co2e) AS grand_total FROM ENRICHED_TRIPS
         )
         SELECT origin_iata AS ORIGIN,
                destination_iata AS DESTINATION,
                COUNT(*) AS FLIGHTS,
                SUM(emissions_kg_co2e) AS TOTAL_KG,
                100.0 * SUM(emissions_kg_co2e) / NULLIF((SELECT grand_total FROM totals), 0) AS PCT_OF_TOTAL,
                AVG(CASE WHEN typical_emissions_kg_co2e > 0
                         THEN emissions_kg_co2e / typical_emissions_kg_co2e
                         ELSE NULL END) AS AVG_RATIO
           FROM ENRICHED_TRIPS
          GROUP BY origin_iata, destination_iata
          ORDER BY TOTAL_KG DESC
          LIMIT ?`,
        [limit],
      );
      const body: TopRoute[] = rows.map((r) => ({
        origin: r.ORIGIN,
        destination: r.DESTINATION,
        flights: Number(r.FLIGHTS),
        total_kg: Number(r.TOTAL_KG),
        pct_of_total: Number(r.PCT_OF_TOTAL),
        avg_ratio: r.AVG_RATIO == null ? null : Number(r.AVG_RATIO),
      }));
      return NextResponse.json(body);
    } catch (err) {
      return NextResponse.json(
        { error: 'Snowflake query failed', detail: (err as Error).message },
        { status: 500 },
      );
    }
  }
}
