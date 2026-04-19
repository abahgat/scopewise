/**
 * GET /api/dashboard/route-deltas → RouteDelta[]
 * Per-route actual vs cabin-agnostic typical (TIM baseline) comparison.
 * Mock mode delegates to fixtureAggregations; live mode reads V_ROUTE_DELTAS
 * (falls back to an inline GROUP BY against ENRICHED_TRIPS if the view is
 * missing).
 */

import { NextResponse } from 'next/server';
import { query, shouldUseMockData } from '@/lib/snowflake';
import { fixtureAggregations } from '@/lib/mocks/fixture-helpers';
import type { RouteDelta } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type ViewRow = {
  ORIGIN: string;
  DESTINATION: string;
  FLIGHTS: number | string;
  TOTAL_ACTUAL_KG: number | string;
  TOTAL_TYPICAL_KG: number | string;
  AVG_RATIO: number | string;
  PCT_OF_TOTAL: number | string;
};

function rowToDelta(r: ViewRow): RouteDelta {
  return {
    origin: r.ORIGIN,
    destination: r.DESTINATION,
    flights: Number(r.FLIGHTS),
    total_actual_kg: Number(r.TOTAL_ACTUAL_KG),
    total_typical_kg: Number(r.TOTAL_TYPICAL_KG),
    avg_ratio: Number(r.AVG_RATIO),
    pct_of_total: Number(r.PCT_OF_TOTAL),
  };
}

export async function GET() {
  if (shouldUseMockData()) {
    const body: RouteDelta[] = fixtureAggregations.routeDeltas();
    return NextResponse.json(body);
  }

  try {
    // Preferred: the view Agent X is building.
    const rows = await query<ViewRow>(
      `SELECT origin AS ORIGIN,
              destination AS DESTINATION,
              flights AS FLIGHTS,
              total_actual_kg AS TOTAL_ACTUAL_KG,
              total_typical_kg AS TOTAL_TYPICAL_KG,
              avg_ratio AS AVG_RATIO,
              pct_of_total AS PCT_OF_TOTAL
         FROM V_ROUTE_DELTAS
        ORDER BY avg_ratio DESC`,
    );
    return NextResponse.json(rows.map(rowToDelta));
  } catch {
    // Fallback: view not present yet. Compute inline against ENRICHED_TRIPS.
    try {
      const rows = await query<ViewRow>(
        `WITH totals AS (
           SELECT SUM(emissions_kg_co2e) AS grand_total
             FROM ENRICHED_TRIPS
         )
         SELECT origin_iata AS ORIGIN,
                destination_iata AS DESTINATION,
                COUNT(*) AS FLIGHTS,
                SUM(emissions_kg_co2e) AS TOTAL_ACTUAL_KG,
                SUM(typical_emissions_kg_co2e) AS TOTAL_TYPICAL_KG,
                AVG(emissions_kg_co2e / NULLIF(typical_emissions_kg_co2e, 0)) AS AVG_RATIO,
                100.0 * SUM(emissions_kg_co2e) / NULLIF((SELECT grand_total FROM totals), 0) AS PCT_OF_TOTAL
           FROM ENRICHED_TRIPS
          WHERE typical_emissions_kg_co2e IS NOT NULL AND typical_emissions_kg_co2e > 0
          GROUP BY origin_iata, destination_iata
          ORDER BY AVG_RATIO DESC`,
      );
      return NextResponse.json(rows.map(rowToDelta));
    } catch (err) {
      return NextResponse.json(
        { error: 'Snowflake query failed', detail: (err as Error).message },
        { status: 500 },
      );
    }
  }
}
