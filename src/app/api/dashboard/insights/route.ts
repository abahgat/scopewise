/**
 * GET /api/dashboard/insights → Insight[]
 * Returns 4–6 insights sorted by impact_tco2e desc. Mock mode delegates to
 * fixtureAggregations.insights(); live mode computes from ENRICHED_TRIPS.
 */

import { NextResponse } from 'next/server';
import { getInsights } from '@/lib/insights';
import type { Insight } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const body: Insight[] = await getInsights();
    return NextResponse.json(body);
  } catch (err) {
    return NextResponse.json(
      { error: 'Insight computation failed', detail: (err as Error).message },
      { status: 500 },
    );
  }
}
