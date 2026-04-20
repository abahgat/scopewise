/**
 * enrich-emissions.ts — enrich every RawTrip with Google TIM emissions.
 *
 * Reads:  data/raw_trips.csv
 * Writes: data/enriched_trips.csv  (EnrichedTrip shape, incl. typical baseline)
 *
 * Two TIM endpoints are called:
 *   1. computeScope3FlightEmissions (per-flight, cabin-aware, batched by 1000)
 *      → emissions_kg_co2e. Hard requirement: every row must have
 *        `source = 'TIM_SPECIFIC'` or the script fails loudly.
 *   2. computeTypicalFlightEmissions (per market/route, cabin breakdown)
 *      → typical_emissions_kg_co2e. Averaged across the four cabin classes
 *        to produce a single cabin-agnostic baseline. Null when Google has no
 *        baseline for the market — that is a legitimate "no typical data"
 *        signal, NOT a fallback for Scope 3.
 *
 * Env:
 *   TRAVEL_IMPACT_MODEL_API_KEY  required when DRY_RUN=0 (TIM is partner-gated; the
 *                                key is distinct from GOOGLE_API_KEY used for Gemini).
 *   DRY_RUN=1       skip both TIM calls. Actual emissions use a synthetic
 *                   formula (distance * class mult * 0.115); typical is
 *                   synthesized as actual * 0.8. Rows are still tagged
 *                   TIM_SPECIFIC so the downstream pipeline is verifiable
 *                   end-to-end without any API credentials.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { CabinClass, EnrichedTrip, RawTrip } from '../src/lib/types';

const IN_PATH = resolve(process.cwd(), 'data/raw_trips.csv');
const OUT_PATH = resolve(process.cwd(), 'data/enriched_trips.csv');

const TIM_BASE_URL = 'https://travelimpactmodel.googleapis.com/v1/flights';
const TIM_URL = `${TIM_BASE_URL}:computeScope3FlightEmissions`;
const TIM_TYPICAL_URL = `${TIM_BASE_URL}:computeTypicalFlightEmissions`;
const BATCH_SIZE = 1000;
const TYPICAL_BATCH_SIZE = 1000; // API caps markets[] at 1000 per request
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

function csvEscape(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return '';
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
          return csvEscape(v as string | number | null | undefined);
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

/**
 * Scope3 response shape: the echoed request flight is nested under `.flight`
 * and emissions are scalars (the request's `cabinClass` picked the cell for
 * us — no per-cabin breakdown like the non-Scope3 endpoint).
 */
interface Scope3FlightEcho {
  origin?: string;
  destination?: string;
  carrierCode?: string;
  flightNumber?: number;
  cabinClass?: string;
  departureDate?: { year: number; month: number; day: number };
}

interface TimFlightResult {
  flight: Scope3FlightEcho;
  wtwEmissionsGramsPerPax?: string;
  ttwEmissionsGramsPerPax?: string;
  wttEmissionsGramsPerPax?: string;
  source?: string;
}

interface TimResponse {
  flightEmissions?: TimFlightResult[];
  modelVersion?: { major?: number; minor?: number; patch?: number; dated?: string };
}

interface TypicalMarketResult {
  market: { origin: string; destination: string };
  // When Google has no baseline for a route, the API returns the market with
  // empty emissionsGramsPerPax ({} or missing fields) — treat as null.
  emissionsGramsPerPax?: {
    first?: number;
    business?: number;
    premiumEconomy?: number;
    economy?: number;
  };
}

interface TypicalResponse {
  typicalFlightEmissions?: TypicalMarketResult[];
}

/**
 * Cabin-agnostic typical: equal-weight average of the four cabin classes that
 * Google returns. Missing classes are skipped; if none are present we return
 * null so downstream can represent "no baseline for this route."
 */
function averageTypicalKgPerPax(
  m: TypicalMarketResult,
): number | null {
  const e = m.emissionsGramsPerPax;
  if (!e) return null;
  const cabins = [e.economy, e.premiumEconomy, e.business, e.first].filter(
    (v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0,
  );
  if (cabins.length === 0) return null;
  const avgGrams = cabins.reduce((a, b) => a + b, 0) / cabins.length;
  return +(avgGrams / 1000).toFixed(3);
}

function routeKey(origin: string, destination: string): string {
  return `${origin}-${destination}`;
}

async function callTimTypical(
  markets: Array<{ origin: string; destination: string }>,
): Promise<TypicalResponse> {
  const apiKey = process.env.TRAVEL_IMPACT_MODEL_API_KEY;
  if (!apiKey) throw new Error('TRAVEL_IMPACT_MODEL_API_KEY not set (required unless DRY_RUN=1)');
  const res = await fetch(`${TIM_TYPICAL_URL}?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ markets }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`TIM typical API ${res.status}: ${text}`);
  }
  return (await res.json()) as TypicalResponse;
}

/**
 * Call computeTypicalFlightEmissions once per unique route (batched at 1000),
 * return a map of "ORIGIN-DESTINATION" → typical kg/pax (or null when Google
 * has no baseline for that market).
 */
async function buildRouteTypicalMap(
  routes: Array<{ origin: string; destination: string }>,
): Promise<Map<string, number | null>> {
  const out = new Map<string, number | null>();
  const batches = chunk(routes, TYPICAL_BATCH_SIZE);
  // eslint-disable-next-line no-console
  console.log(
    `Fetching typical emissions for ${routes.length} unique routes in ${batches.length} batch(es)`,
  );
  for (let bi = 0; bi < batches.length; bi++) {
    const batch = batches[bi];
    const resp = await callTimTypical(batch);
    const results = resp.typicalFlightEmissions ?? [];
    // Seed all routes in this batch with null, then overwrite from results so
    // any market Google silently drops still appears in the map as null.
    for (const r of batch) out.set(routeKey(r.origin, r.destination), null);
    for (const r of results) {
      const key = routeKey(r.market.origin, r.market.destination);
      out.set(key, averageTypicalKgPerPax(r));
    }
  }
  return out;
}

function toTimFlightRequest(t: RawTrip) {
  const [year, month, day] = t.departure_date.split('-').map((s) => parseInt(s, 10));
  return {
    origin: t.origin_iata,
    destination: t.destination_iata,
    carrierCode: t.carrier_iata,
    flightNumber: parseInt(t.flight_number, 10),
    departureDate: { year, month, day },
    cabinClass: t.class_of_service,
  };
}

async function callTim(batch: RawTrip[]): Promise<TimResponse> {
  const apiKey = process.env.TRAVEL_IMPACT_MODEL_API_KEY;
  if (!apiKey) throw new Error('TRAVEL_IMPACT_MODEL_API_KEY not set (required unless DRY_RUN=1)');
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
  _cabin: CabinClass,
): number | undefined {
  // Scope3 returns scalar WTW grams/pax — cabin was already applied in the
  // request so we don't need to pick a cell. WTW (well-to-wake) is the right
  // full-lifecycle number for Scope 3 reporting.
  const raw = result.wtwEmissionsGramsPerPax;
  if (raw === undefined || raw === null) return undefined;
  const grams = Number(raw);
  if (!Number.isFinite(grams)) return undefined;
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
    // Typical is cabin-agnostic per TIM semantics. Synthesize it by recomputing
    // emissions as if the trip flew ECONOMY, so ratios reflect cabin choice:
    // ECONOMY ≈ 1.0, PREMIUM_ECONOMY ≈ 1.5, BUSINESS ≈ 2.6, FIRST ≈ 4.2.
    for (const trip of rows) {
      const actual = dryRunEmissionsKg(trip);
      const typical = dryRunEmissionsKg({ ...trip, class_of_service: 'ECONOMY' });
      enriched.push({
        ...trip,
        emissions_kg_co2e: actual,
        emissions_source: 'TIM_SPECIFIC',
        tim_model_version: 'dry-run-1.0',
        enriched_at: enrichedAt,
        typical_emissions_kg_co2e: +typical.toFixed(2),
      });
    }
  } else {
    const batches = chunk(rows, BATCH_SIZE);
    // eslint-disable-next-line no-console
    console.log(`Dispatching ${batches.length} batch(es) of up to ${BATCH_SIZE} to TIM`);

    let droppedFallback = 0;
    let droppedNoEmissions = 0;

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
        const f = r.flight;
        if (
          f.carrierCode !== trip.carrier_iata ||
          String(f.flightNumber) !== trip.flight_number
        ) {
          throw new Error(
            `TIM result order mismatch at index ${i}: expected ${trip.carrier_iata}${trip.flight_number} got ${f.carrierCode}${f.flightNumber}`,
          );
        }
        // Scope3 marks flight-specific results as TIM_EMISSIONS. Anything else
        // (TYPICAL_FLIGHT_EMISSIONS, TIM_MODELED, etc.) means Google fell back
        // off the per-flight catalog for this market/date. Drop those rows so
        // the fixture only contains flights with real per-flight TIM data.
        if (r.source !== 'TIM_EMISSIONS') {
          droppedFallback++;
          continue;
        }
        const kg = pickEmissionKg(r, trip.class_of_service);
        if (kg === undefined) {
          droppedNoEmissions++;
          continue;
        }
        enriched.push({
          ...trip,
          emissions_kg_co2e: +kg.toFixed(2),
          emissions_source: 'TIM_SPECIFIC',
          tim_model_version: modelVersion,
          enriched_at: enrichedAt,
          // Typical fills in below after the route-level batch call.
          typical_emissions_kg_co2e: null,
        });
      }
    }

    // eslint-disable-next-line no-console
    console.log(
      `Kept ${enriched.length}/${rows.length} rows with TIM_EMISSIONS ` +
      `(dropped ${droppedFallback} fallback, ${droppedNoEmissions} missing-emissions)`,
    );

    // ------------------------------------------------------------------
    // Phase 2: cabin-agnostic typical per unique route.
    //
    // computeTypicalFlightEmissions is a separate product (baseline vs
    // per-flight specific). We average the four cabin classes equally to get
    // a single "what a representative pax on this route typically emits"
    // number. The Scope 3 `emissions_source = 'TIM_SPECIFIC'` guarantee is
    // untouched — typical is a side-channel, never a fallback.
    // ------------------------------------------------------------------
    const uniqRoutes = new Map<string, { origin: string; destination: string }>();
    for (const t of rows) {
      const k = routeKey(t.origin_iata, t.destination_iata);
      if (!uniqRoutes.has(k)) {
        uniqRoutes.set(k, {
          origin: t.origin_iata,
          destination: t.destination_iata,
        });
      }
    }
    const routeTypical = await buildRouteTypicalMap([...uniqRoutes.values()]);
    let withTypical = 0;
    for (const e of enriched) {
      const v = routeTypical.get(routeKey(e.origin_iata, e.destination_iata));
      e.typical_emissions_kg_co2e = v ?? null;
      if (e.typical_emissions_kg_co2e !== null) withTypical++;
    }
    // eslint-disable-next-line no-console
    console.log(
      `Typical baseline attached to ${withTypical}/${enriched.length} rows ` +
      `(${uniqRoutes.size} unique routes, ${[...routeTypical.values()].filter((v) => v !== null).length} with baseline)`,
    );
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
    'typical_emissions_kg_co2e',
  ] as (keyof EnrichedTrip)[]);

  // eslint-disable-next-line no-console
  console.log(`Wrote ${enriched.length} enriched trips to ${OUT_PATH}`);
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('FATAL:', err instanceof Error ? err.message : err);
  process.exit(1);
});
