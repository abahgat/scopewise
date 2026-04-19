/**
 * GET /api/dashboard/timeseries → TimeSeriesPoint[]
 * Monthly kg CO2e bucketed by class of service.
 */

import { NextResponse } from 'next/server';
import { query, shouldUseMockData } from '@/lib/snowflake';
import { fixtureAggregations } from '@/lib/mocks/fixture-helpers';
import type { TimeSeriesPoint } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type ViewRow = {
  MONTH: string;
  ECONOMY: number | string;
  PREMIUM_ECONOMY: number | string;
  BUSINESS: number | string;
  FIRST: number | string;
};

export async function GET() {
  if (shouldUseMockData()) {
    const body: TimeSeriesPoint[] = fixtureAggregations.timeseries();
    return NextResponse.json(body);
  }

  try {
    const rows = await query<ViewRow>(
      `SELECT month AS MONTH,
              COALESCE(SUM(CASE WHEN class_of_service = 'ECONOMY' THEN total_kg END), 0) AS ECONOMY,
              COALESCE(SUM(CASE WHEN class_of_service = 'PREMIUM_ECONOMY' THEN total_kg END), 0) AS PREMIUM_ECONOMY,
              COALESCE(SUM(CASE WHEN class_of_service = 'BUSINESS' THEN total_kg END), 0) AS BUSINESS,
              COALESCE(SUM(CASE WHEN class_of_service = 'FIRST' THEN total_kg END), 0) AS FIRST
         FROM V_CLASS_BREAKDOWN_MONTHLY
        GROUP BY month
        ORDER BY month ASC`,
    );
    const body: TimeSeriesPoint[] = rows.map((r) => ({
      month: r.MONTH,
      economy: Number(r.ECONOMY),
      premium_economy: Number(r.PREMIUM_ECONOMY),
      business: Number(r.BUSINESS),
      first: Number(r.FIRST),
    }));
    return NextResponse.json(body);
  } catch (err) {
    return NextResponse.json(
      { error: 'Snowflake query failed', detail: (err as Error).message },
      { status: 500 },
    );
  }
}
