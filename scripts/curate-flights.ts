/**
 * curate-flights.ts — validate the real_flights.json catalog against Google TIM.
 *
 * Every entry must resolve to source = "TIM_SPECIFIC" with a recent past departure
 * date. Any fallback causes a non-zero exit. Dry-run mode skips the network call
 * and only validates the structural shape of the catalog.
 *
 * Env:
 *   GOOGLE_API_KEY   required when DRY_RUN is unset/0
 *   DRY_RUN=1        skip network, structural validation only
 *
 * Usage:
 *   npx tsx scripts/curate-flights.ts
 *   DRY_RUN=1 npx tsx scripts/curate-flights.ts
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { RealFlight } from '../src/lib/types';

const CATALOG_PATH = resolve(process.cwd(), 'data/real_flights.json');
const LOG_PATH = resolve(process.cwd(), 'data/tim-catalog-validation.log');
const TIM_URL =
  'https://travelimpactmodel.googleapis.com/v1/flights:computeScope3FlightEmissions';
const DRY_RUN = process.env.DRY_RUN === '1';
// Recent past date (catalog validation uses ECONOMY + known stable schedule date).
const VALIDATION_DATE = '2025-10-15';
const BATCH_SIZE = 1000;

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

function log(line: string) {
  const stamped = `[${new Date().toISOString()}] ${line}`;
  // eslint-disable-next-line no-console
  console.log(stamped);
  try {
    writeFileSync(LOG_PATH, stamped + '\n', { flag: 'a' });
  } catch {
    /* ignore */
  }
}

function validateShape(flights: RealFlight[]): string[] {
  const errors: string[] = [];
  flights.forEach((f, i) => {
    if (typeof f.carrier !== 'string' || f.carrier.length !== 2) {
      errors.push(`row ${i}: carrier must be 2-char IATA, got "${f.carrier}"`);
    }
    if (typeof f.flight_number !== 'string' || !/^\d{1,4}$/.test(f.flight_number)) {
      errors.push(`row ${i}: flight_number must be numeric string, got "${f.flight_number}"`);
    }
    if (typeof f.origin !== 'string' || f.origin.length !== 3) {
      errors.push(`row ${i}: origin must be 3-char IATA, got "${f.origin}"`);
    }
    if (typeof f.destination !== 'string' || f.destination.length !== 3) {
      errors.push(`row ${i}: destination must be 3-char IATA, got "${f.destination}"`);
    }
    if (f.origin === f.destination) {
      errors.push(`row ${i}: origin and destination must differ (${f.origin})`);
    }
  });
  return errors;
}

function chunk<T>(arr: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

function toTimFlight(f: RealFlight, date: string) {
  const [year, month, day] = date.split('-').map((s) => parseInt(s, 10));
  return {
    origin: f.origin,
    destination: f.destination,
    operatingCarrierCode: f.carrier,
    flightNumber: parseInt(f.flight_number, 10),
    departureDate: { year, month, day },
  };
}

async function callTim(batch: RealFlight[]): Promise<TimResponse> {
  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    throw new Error('GOOGLE_API_KEY not set (required unless DRY_RUN=1)');
  }
  const body = { flights: batch.map((f) => toTimFlight(f, VALIDATION_DATE)) };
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

async function main() {
  // Clear log
  try {
    writeFileSync(LOG_PATH, '');
  } catch {
    /* ignore */
  }

  log(`Loading catalog from ${CATALOG_PATH}`);
  const raw = readFileSync(CATALOG_PATH, 'utf-8');
  const catalog = JSON.parse(raw) as RealFlight[];
  if (!Array.isArray(catalog) || catalog.length === 0) {
    log('ERROR: catalog is empty or not an array');
    process.exit(1);
  }
  log(`Loaded ${catalog.length} entries`);

  const shapeErrors = validateShape(catalog);
  if (shapeErrors.length > 0) {
    log(`Found ${shapeErrors.length} shape errors:`);
    shapeErrors.slice(0, 20).forEach((e) => log('  ' + e));
    process.exit(1);
  }
  log('Shape validation: OK');

  if (DRY_RUN) {
    log('DRY_RUN=1 — skipping TIM network validation');
    log(`SUCCESS: ${catalog.length} entries structurally valid`);
    return;
  }

  const batches = chunk(catalog, BATCH_SIZE);
  log(`Dispatching ${batches.length} batch(es) of up to ${BATCH_SIZE} to TIM`);

  const fallbacks: Array<{ carrier: string; flight_number: string; route: string; source: string }> = [];
  let specificCount = 0;

  for (let bi = 0; bi < batches.length; bi++) {
    const batch = batches[bi];
    log(`Batch ${bi + 1}/${batches.length} (${batch.length} flights)`);
    const response = await callTim(batch);
    const results = response.flightEmissions ?? [];
    if (results.length !== batch.length) {
      log(
        `WARN: batch size ${batch.length} but TIM returned ${results.length} results`,
      );
    }
    results.forEach((r) => {
      const src = r.source ?? 'UNKNOWN';
      if (src === 'TIM_SPECIFIC') {
        specificCount++;
      } else {
        fallbacks.push({
          carrier: r.operatingCarrierCode,
          flight_number: String(r.flightNumber),
          route: `${r.origin}-${r.destination}`,
          source: src,
        });
      }
    });
  }

  log(`TIM_SPECIFIC: ${specificCount} / ${catalog.length}`);
  if (fallbacks.length > 0) {
    log(`FALLBACKS DETECTED: ${fallbacks.length}`);
    fallbacks.forEach((f) =>
      log(`  FALLBACK ${f.carrier}${f.flight_number} ${f.route} → ${f.source}`),
    );
    log('Fix or remove these entries and re-run.');
    process.exit(1);
  }

  log(`SUCCESS: all ${specificCount} entries resolved as TIM_SPECIFIC`);
}

main().catch((err) => {
  log(`FATAL: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
