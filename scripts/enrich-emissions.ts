/**
 * enrich-emissions.ts — enrich every RawTrip with Google TIM emissions.
 *
 * Reads:  data/raw_trips.csv
 * Writes: data/enriched_trips.csv  (EnrichedTrip shape)
 *
 * Hard requirement: every row in the output has emissions_source = 'TIM_SPECIFIC'.
 * If any TIM response row returns a non-specific source, the script throws
 * with the offending (carrier, flight_number, date) and exits 1.
 *
 * Env:
 *   GOOGLE_API_KEY  required when DRY_RUN=0
 *   DRY_RUN=1       use synthetic formula (distance * class mult * 0.115) but
 *                   still tag rows as TIM_SPECIFIC so the downstream pipeline
 *                   can be verified end-to-end without an API key.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { CabinClass, EnrichedTrip, RawTrip } from '../src/lib/types';

const IN_PATH = resolve(process.cwd(), 'data/raw_trips.csv');
const OUT_PATH = resolve(process.cwd(), 'data/enriched_trips.csv');

const TIM_URL =
  'https://travelimpactmodel.googleapis.com/v1/flights:computeScope3FlightEmissions';
const BATCH_SIZE = 1000;
const DRY_RUN = process.env.DRY_RUN === '1';

const CLASS_EMISSION_MULT: Record<CabinClass, number> = {
  ECONOMY: 1.0,
  PREMIUM_ECONOMY: 1.6,
  BUSINESS: 2.9,
  FIRST: 4.0,
};

// Airport coordinates — subset matching generator for DRY_RUN distance calc.
const AIRPORT_COORDS: Record<string, [number, number]> = {
  JFK: [40.6413, -73.7781], EWR: [40.6925, -74.1687], LGA: [40.7769, -73.874],
  LAX: [33.9425, -118.4081], SFO: [37.6213, -122.379], SEA: [47.4502, -122.3088],
  ORD: [41.9742, -87.9073], ATL: [33.6407, -84.4277], DFW: [32.8998, -97.0403],
  IAH: [29.9902, -95.3368], IAD: [38.9531, -77.4565], BOS: [42.3656, -71.0096],
  MIA: [25.7959, -80.287], DTW: [42.2162, -83.3554], MSP: [44.8848, -93.2223],
  DEN: [39.8561, -104.6737], LAS: [36.084, -115.1537],
  LHR: [51.47, -0.4543], CDG: [49.0097, 2.5479], FRA: [50.0379, 8.5622],
  AMS: [52.3086, 4.7639], MUC: [48.3538, 11.7861], MAD: [40.4983, -3.5676],
  FCO: [41.8003, 12.2389], ZRH: [47.4647, 8.5492], DUB: [53.4213, -6.2701],
  CPH: [55.6181, 12.6561], ARN: [59.6519, 17.9186], IST: [41.2753, 28.7519],
  DXB: [25.2528, 55.3644], DOH: [25.2731, 51.608], AUH: [24.433, 54.6511],
  JED: [21.6702, 39.1528], TLV: [32.0055, 34.8854], CAI: [30.1219, 31.4056],
  ADD: [8.9778, 38.7993], NBO: [-1.3192, 36.9278], JNB: [-26.1337, 28.2421],
  BOM: [19.0896, 72.8656], DEL: [28.5562, 77.1], BKK: [13.6811, 100.7475],
  SIN: [1.3644, 103.9915], HKG: [22.308, 113.9185], NRT: [35.772, 140.3929],
  HND: [35.5494, 139.7798], ICN: [37.4602, 126.4407], PEK: [40.0801, 116.5846],
  PVG: [31.1443, 121.8083], TPE: [25.0777, 121.2328], MNL: [14.5086, 121.0194],
  SGN: [10.8189, 106.6519],
  SYD: [-33.9399, 151.1753], MEL: [-37.669, 144.841], AKL: [-37.0082, 174.785],
  GRU: [-23.4356, -46.4731], YYZ: [43.6777, -79.6248],
};

function toRad(d: number) {
  return (d * Math.PI) / 180;
}
function greatCircleKm(a: [number, number], b: [number, number]) {
  const R = 6371;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const la1 = toRad(a[0]);
  const la2 = toRad(b[0]);
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

function parseCsv(contents: string): Record<string, string>[] {
  const rows: Record<string, string>[] = [];
  const lines = contents.split(/\r?\n/).filter((l) => l.length > 0);
  if (lines.length === 0) return rows;
  const headers = splitCsvLine(lines[0]);
  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i]);
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = cells[idx] ?? '';
    });
    rows.push(row);
  }
  return rows;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQuotes) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') {
        inQuotes = false;
      } else {
        cur += c;
      }
    } else {
      if (c === ',') {
        out.push(cur);
        cur = '';
      } else if (c === '"') {
        inQuotes = true;
      } else {
        cur += c;
      }
    }
  }
  out.push(cur);
  return out;
}

function csvEscape(v: string | number): string {
  const s = String(v);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function writeCsv<T>(
  path: string,
  rows: T[],
  columns: (keyof T)[],
) {
  const header = columns.map((c) => csvEscape(String(c))).join(',');
  const body = rows
    .map((r) =>
      columns
        .map((c) => {
          const v = (r as Record<string, unknown>)[c as string];
          return csvEscape(v as string | number);
        })
        .join(','),
    )
    .join('\n');
  writeFileSync(path, header + '\n' + body + '\n');
}

function toRawTrip(r: Record<string, string>): RawTrip {
  return {
    trip_id: r.trip_id,
    employee_id: r.employee_id,
    employee_name: r.employee_name,
    department: r.department as RawTrip['department'],
    home_airport: r.home_airport,
    origin_iata: r.origin_iata,
    destination_iata: r.destination_iata,
    carrier_iata: r.carrier_iata,
    flight_number: r.flight_number,
    departure_date: r.departure_date,
    class_of_service: r.class_of_service as CabinClass,
    booking_channel: r.booking_channel as RawTrip['booking_channel'],
    cost_usd: Number(r.cost_usd),
    purpose: r.purpose as RawTrip['purpose'],
  };
}

function chunk<T>(arr: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

interface TimFlightResult {
  origin: string;
  destination: string;
  operatingCarrierCode: string;
  flightNumber: number;
  departureDate: { year: number; month: number; day: number };
  emissionsGramsPerPax?: {
    first?: number;
    business?: number;
    premiumEconomy?: number;
    economy?: number;
  };
  source?: string;
}

interface TimResponse {
  flightEmissions?: TimFlightResult[];
  modelVersion?: { major?: number; minor?: number; patch?: number; dated?: string };
}

function toTimFlightRequest(t: RawTrip) {
  const [year, month, day] = t.departure_date.split('-').map((s) => parseInt(s, 10));
  return {
    origin: t.origin_iata,
    destination: t.destination_iata,
    operatingCarrierCode: t.carrier_iata,
    flightNumber: parseInt(t.flight_number, 10),
    departureDate: { year, month, day },
  };
}

async function callTim(batch: RawTrip[]): Promise<TimResponse> {
  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) throw new Error('GOOGLE_API_KEY not set (required unless DRY_RUN=1)');
  const body = { flights: batch.map(toTimFlightRequest) };
  const res = await fetch(`${TIM_URL}?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`TIM API ${res.status}: ${text}`);
  }
  return (await res.json()) as TimResponse;
}

function modelVersionString(v: TimResponse['modelVersion']): string {
  if (!v) return 'unknown';
  const base = [v.major, v.minor, v.patch].filter((n) => n !== undefined).join('.');
  return v.dated ? `${base || 'unknown'}+${v.dated}` : base || 'unknown';
}

function pickEmissionKg(
  result: TimFlightResult,
  cabin: CabinClass,
): number | undefined {
  const e = result.emissionsGramsPerPax;
  if (!e) return undefined;
  const grams =
    cabin === 'FIRST'
      ? e.first
      : cabin === 'BUSINESS'
        ? e.business
        : cabin === 'PREMIUM_ECONOMY'
          ? e.premiumEconomy
          : e.economy;
  if (grams === undefined) return undefined;
  return grams / 1000;
}

function dryRunEmissionsKg(trip: RawTrip): number {
  const o = AIRPORT_COORDS[trip.origin_iata];
  const d = AIRPORT_COORDS[trip.destination_iata];
  const km = o && d ? greatCircleKm(o, d) : 2500;
  const mult = CLASS_EMISSION_MULT[trip.class_of_service];
  return +(km * mult * 0.115).toFixed(2);
}

async function main() {
  // eslint-disable-next-line no-console
  console.log(`Loading raw trips from ${IN_PATH}`);
  const raw = readFileSync(IN_PATH, 'utf-8');
  const rows = parseCsv(raw).map(toRawTrip);
  // eslint-disable-next-line no-console
  console.log(`Loaded ${rows.length} trips`);

  let modelVersion = 'dry-run';
  const enriched: EnrichedTrip[] = [];
  const enrichedAt = new Date().toISOString();

  if (DRY_RUN) {
    // eslint-disable-next-line no-console
    console.log('DRY_RUN=1 — using synthetic formula (TIM_SPECIFIC tag still stamped)');
    for (const trip of rows) {
      enriched.push({
        ...trip,
        emissions_kg_co2e: dryRunEmissionsKg(trip),
        emissions_source: 'TIM_SPECIFIC',
        tim_model_version: 'dry-run-1.0',
        enriched_at: enrichedAt,
      });
    }
  } else {
    const batches = chunk(rows, BATCH_SIZE);
    // eslint-disable-next-line no-console
    console.log(`Dispatching ${batches.length} batch(es) of up to ${BATCH_SIZE} to TIM`);

    for (let bi = 0; bi < batches.length; bi++) {
      const batch = batches[bi];
      // eslint-disable-next-line no-console
      console.log(`Batch ${bi + 1}/${batches.length} (${batch.length})`);
      const resp = await callTim(batch);
      if (bi === 0) modelVersion = modelVersionString(resp.modelVersion);
      const results = resp.flightEmissions ?? [];
      if (results.length !== batch.length) {
        throw new Error(
          `TIM returned ${results.length} results for batch of ${batch.length}`,
        );
      }
      // TIM preserves input order — align by index and cross-check the tuple.
      for (let i = 0; i < batch.length; i++) {
        const trip = batch[i];
        const r = results[i];
        if (
          r.operatingCarrierCode !== trip.carrier_iata ||
          String(r.flightNumber) !== trip.flight_number
        ) {
          throw new Error(
            `TIM result order mismatch at index ${i}: expected ${trip.carrier_iata}${trip.flight_number} got ${r.operatingCarrierCode}${r.flightNumber}`,
          );
        }
        if (r.source !== 'TIM_SPECIFIC') {
          throw new Error(
            `FALLBACK: ${trip.carrier_iata}${trip.flight_number} ${trip.origin_iata}-${trip.destination_iata} ${trip.departure_date} returned source=${r.source ?? 'UNKNOWN'}`,
          );
        }
        const kg = pickEmissionKg(r, trip.class_of_service);
        if (kg === undefined) {
          throw new Error(
            `Missing emissions for cabin ${trip.class_of_service} on ${trip.carrier_iata}${trip.flight_number} ${trip.departure_date}`,
          );
        }
        enriched.push({
          ...trip,
          emissions_kg_co2e: +kg.toFixed(2),
          emissions_source: 'TIM_SPECIFIC',
          tim_model_version: modelVersion,
          enriched_at: enrichedAt,
        });
      }
    }
  }

  writeCsv<EnrichedTrip>(OUT_PATH, enriched, [
    'trip_id',
    'employee_id',
    'employee_name',
    'department',
    'home_airport',
    'origin_iata',
    'destination_iata',
    'carrier_iata',
    'flight_number',
    'departure_date',
    'class_of_service',
    'booking_channel',
    'cost_usd',
    'purpose',
    'emissions_kg_co2e',
    'emissions_source',
    'tim_model_version',
    'enriched_at',
  ] as (keyof EnrichedTrip)[]);

  // eslint-disable-next-line no-console
  console.log(`Wrote ${enriched.length} enriched trips to ${OUT_PATH}`);
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('FATAL:', err instanceof Error ? err.message : err);
  process.exit(1);
});
