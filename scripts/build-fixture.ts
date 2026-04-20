/**
 * build-fixture.ts — convert data/enriched_trips.csv to the JSON fixture
 * consumed by src/lib/mocks/fixture-helpers.ts for USE_MOCK_DATA=1.
 *
 * Usage: npx tsx scripts/build-fixture.ts
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { EnrichedTrip } from '../src/lib/types';

const IN_PATH = resolve(process.cwd(), 'data/enriched_trips.csv');
const OUT_PATH = resolve(process.cwd(), 'src/lib/mocks/trips-fixture.json');

const NUMERIC_FIELDS = new Set<keyof EnrichedTrip>([
  'cost_usd',
  'emissions_kg_co2e',
  'typical_emissions_kg_co2e',
]);

function parseCsv(raw: string): EnrichedTrip[] {
  const lines = raw.trim().split(/\r?\n/);
  const headers = lines[0].split(',') as (keyof EnrichedTrip)[];
  return lines.slice(1).map((line) => {
    const values = line.split(',');
    const row: Record<string, unknown> = {};
    headers.forEach((h, i) => {
      const v = values[i];
      if (NUMERIC_FIELDS.has(h)) {
        row[h] = v === '' ? null : Number(v);
      } else {
        row[h] = v;
      }
    });
    return row as unknown as EnrichedTrip;
  });
}

const raw = readFileSync(IN_PATH, 'utf-8');
const rows = parseCsv(raw);
writeFileSync(OUT_PATH, JSON.stringify(rows, null, 2));
// eslint-disable-next-line no-console
console.log(`Wrote ${rows.length} trips to ${OUT_PATH}`);
