/**
 * GET /api/dashboard/kpis → KpiResponse
 * Mock mode delegates to fixtureAggregations; live mode reads V_EXEC_SUMMARY.
 */

import { NextResponse } from 'next/server';
import { query, shouldUseMockData } from '@/lib/snowflake';
import { fixtureAggregations } from '@/lib/mocks/fixture-helpers';
import type { KpiResponse } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type ViewRow = {
  TOTAL_TCO2E: number | string;
  PER_EMPLOYEE_AVG: number | string;
  TREND_PCT: number | string;
  FLIGHT_COUNT: number | string;
};

export async function GET() {
  if (shouldUseMockData()) {
    const body: KpiResponse = fixtureAggregations.kpis();
    return NextResponse.json(body);
  }

  try {
    const rows = await query<ViewRow>(`SELECT * FROM V_EXEC_SUMMARY LIMIT 1`);
    const r = rows[0];
    if (!r) {
      return NextResponse.json(fixtureAggregations.kpis());
    }
    const body: KpiResponse = {
      totalTCO2e: Number(r.TOTAL_TCO2E),
      perEmployeeAvg: Number(r.PER_EMPLOYEE_AVG),
      trendPct: Number(r.TREND_PCT),
      flightCount: Number(r.FLIGHT_COUNT),
    };
    return NextResponse.json(body);
  } catch (err) {
    return NextResponse.json(
      {
        error: 'Snowflake query failed',
        detail: (err as Error).message,
      },
      { status: 500 },
    );
  }
}
