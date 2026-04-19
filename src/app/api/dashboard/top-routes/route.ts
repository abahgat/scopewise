/**
 * GET /api/dashboard/top-routes?limit=N → TopRoute[]
 * Default limit 10, capped at 50.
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
      `SELECT origin AS ORIGIN,
              destination AS DESTINATION,
              flights AS FLIGHTS,
              total_kg AS TOTAL_KG,
              pct_of_total AS PCT_OF_TOTAL
         FROM V_TOP_ROUTES
        ORDER BY total_kg DESC
        LIMIT ?`,
      [limit],
    );
    const body: TopRoute[] = rows.map((r) => ({
      origin: r.ORIGIN,
      destination: r.DESTINATION,
      flights: Number(r.FLIGHTS),
      total_kg: Number(r.TOTAL_KG),
      pct_of_total: Number(r.PCT_OF_TOTAL),
    }));
    return NextResponse.json(body);
  } catch (err) {
    return NextResponse.json(
      { error: 'Snowflake query failed', detail: (err as Error).message },
      { status: 500 },
    );
  }
}
