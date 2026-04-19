/**
 * GET /api/dashboard/flight-deltas?limit=N → TripDelta[]
 * Per-trip actual vs cabin-agnostic typical, worst-ratio first. Default limit 10.
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, shouldUseMockData } from '@/lib/snowflake';
import { fixtureAggregations } from '@/lib/mocks/fixture-helpers';
import type { TripDelta } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function parseLimit(raw: string | null): number {
  const n = raw == null ? 10 : Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n <= 0) return 10;
  return Math.min(n, 100);
}

type SnowflakeTripRow = Record<string, unknown>;

function rowToTripDelta(r: SnowflakeTripRow): TripDelta {
  // Snowflake returns uppercase column names by default.
  const get = (k: string) =>
    r[k.toUpperCase()] !== undefined ? r[k.toUpperCase()] : r[k];
  return {
    trip_id: String(get('trip_id')),
    employee_id: String(get('employee_id')),
    employee_name: String(get('employee_name')),
    department: get('department') as TripDelta['department'],
    home_airport: String(get('home_airport')),
    origin_iata: String(get('origin_iata')),
    destination_iata: String(get('destination_iata')),
    carrier_iata: String(get('carrier_iata')),
    flight_number: String(get('flight_number')),
    departure_date: String(get('departure_date')),
    class_of_service: get('class_of_service') as TripDelta['class_of_service'],
    booking_channel: get('booking_channel') as TripDelta['booking_channel'],
    cost_usd: Number(get('cost_usd')),
    purpose: get('purpose') as TripDelta['purpose'],
    emissions_kg_co2e: Number(get('emissions_kg_co2e')),
    emissions_source: 'TIM_SPECIFIC',
    tim_model_version: String(get('tim_model_version')),
    enriched_at: String(get('enriched_at')),
    typical_emissions_kg_co2e:
      get('typical_emissions_kg_co2e') == null
        ? null
        : Number(get('typical_emissions_kg_co2e')),
    ratio: get('ratio') == null ? null : Number(get('ratio')),
  };
}

export async function GET(req: NextRequest) {
  const limit = parseLimit(req.nextUrl.searchParams.get('limit'));

  if (shouldUseMockData()) {
    const body: TripDelta[] = fixtureAggregations.flightDeltas(limit);
    return NextResponse.json(body);
  }

  try {
    const rows = await query<SnowflakeTripRow>(
      `SELECT *,
              emissions_kg_co2e / NULLIF(typical_emissions_kg_co2e, 0) AS ratio
         FROM ENRICHED_TRIPS
        WHERE typical_emissions_kg_co2e IS NOT NULL
          AND typical_emissions_kg_co2e > 0
        ORDER BY ratio DESC
        LIMIT ?`,
      [limit],
    );
    return NextResponse.json(rows.map(rowToTripDelta));
  } catch (err) {
    return NextResponse.json(
      { error: 'Snowflake query failed', detail: (err as Error).message },
      { status: 500 },
    );
  }
}
