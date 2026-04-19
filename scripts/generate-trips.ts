/**
 * generate-trips.ts — synthetic corporate trips on top of real flights.
 *
 * Produces:
 *   data/raw_trips.csv          — 2000 rows matching RawTrip type
 *   data/employees.csv          — 180 employees (for Snowflake EMPLOYEES table)
 *
 * Deterministic: faker seed = 42. Reruns produce identical output.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { faker } from '@faker-js/faker';
import type {
  BookingChannel,
  CabinClass,
  Department,
  Employee,
  RawTrip,
  RealFlight,
  TripPurpose,
} from '../src/lib/types';

const CATALOG_PATH = resolve(process.cwd(), 'data/real_flights.json');
const OUT_TRIPS = resolve(process.cwd(), 'data/raw_trips.csv');
const OUT_EMPLOYEES = resolve(process.cwd(), 'data/employees.csv');

const NUM_EMPLOYEES = 180;
const NUM_TRIPS = 2000;
const WINDOW_START = new Date('2024-10-01T00:00:00Z');
const WINDOW_END = new Date('2026-03-31T23:59:59Z');

const DEPARTMENTS: Department[] = [
  'SALES',
  'ENGINEERING',
  'EXEC',
  'MARKETING',
  'OPERATIONS',
  'FINANCE',
];

// Headcount per department (totals 180).
const DEPT_HEADCOUNT: Record<Department, number> = {
  SALES: 50,
  ENGINEERING: 60,
  EXEC: 10,
  MARKETING: 25,
  OPERATIONS: 20,
  FINANCE: 15,
};

// Per-employee travel volume multiplier by department.
const DEPT_VOLUME_MULT: Record<Department, number> = {
  SALES: 3.0,
  ENGINEERING: 0.5,
  EXEC: 2.0,
  MARKETING: 1.2,
  OPERATIONS: 1.0,
  FINANCE: 0.8,
};

// Class-of-service distribution (must sum to 1) by department.
const DEPT_CLASS_MIX: Record<Department, Record<CabinClass, number>> = {
  SALES:       { ECONOMY: 0.55, PREMIUM_ECONOMY: 0.25, BUSINESS: 0.18, FIRST: 0.02 },
  ENGINEERING: { ECONOMY: 0.80, PREMIUM_ECONOMY: 0.15, BUSINESS: 0.05, FIRST: 0.00 },
  EXEC:        { ECONOMY: 0.10, PREMIUM_ECONOMY: 0.20, BUSINESS: 0.50, FIRST: 0.20 },
  MARKETING:   { ECONOMY: 0.65, PREMIUM_ECONOMY: 0.25, BUSINESS: 0.10, FIRST: 0.00 },
  OPERATIONS:  { ECONOMY: 0.70, PREMIUM_ECONOMY: 0.20, BUSINESS: 0.10, FIRST: 0.00 },
  FINANCE:     { ECONOMY: 0.55, PREMIUM_ECONOMY: 0.30, BUSINESS: 0.13, FIRST: 0.02 },
};

const DEPT_PURPOSE_MIX: Record<Department, Record<TripPurpose, number>> = {
  SALES:       { CLIENT: 0.70, INTERNAL: 0.10, CONFERENCE: 0.15, RECRUITING: 0.05 },
  ENGINEERING: { CLIENT: 0.05, INTERNAL: 0.45, CONFERENCE: 0.40, RECRUITING: 0.10 },
  EXEC:        { CLIENT: 0.35, INTERNAL: 0.35, CONFERENCE: 0.25, RECRUITING: 0.05 },
  MARKETING:   { CLIENT: 0.20, INTERNAL: 0.25, CONFERENCE: 0.55, RECRUITING: 0.00 },
  OPERATIONS:  { CLIENT: 0.15, INTERNAL: 0.55, CONFERENCE: 0.25, RECRUITING: 0.05 },
  FINANCE:     { CLIENT: 0.10, INTERNAL: 0.70, CONFERENCE: 0.15, RECRUITING: 0.05 },
};

const BOOKING_CHANNEL_MIX: Record<BookingChannel, number> = {
  CONCUR: 0.70,
  DIRECT: 0.20,
  AGENT: 0.10,
};

// Class multiplier for cost scaling (not emissions — TIM handles that).
const CLASS_COST_MULT: Record<CabinClass, number> = {
  ECONOMY: 1.0,
  PREMIUM_ECONOMY: 1.8,
  BUSINESS: 4.0,
  FIRST: 7.0,
};

// Base USD per km for economy (roughly tuned to typical enterprise fares).
const USD_PER_KM_ECONOMY = 0.18;

// Seasonal multiplier by month (Mar/Oct/Nov heavier; Jul/Dec lighter).
const MONTH_SEASON_MULT: Record<number, number> = {
  1: 0.9,   // Jan
  2: 1.0,   // Feb
  3: 1.4,   // Mar
  4: 1.1,   // Apr
  5: 1.1,   // May
  6: 0.95,  // Jun
  7: 0.6,   // Jul
  8: 0.8,   // Aug
  9: 1.15,  // Sep
  10: 1.4,  // Oct
  11: 1.3,  // Nov
  12: 0.6,  // Dec
};

// Airport coordinates for distance estimation (~55 airports in catalog).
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

function weightedPick<T extends string>(mix: Record<T, number>): T {
  const entries = Object.entries(mix) as [T, number][];
  const r = faker.number.float({ min: 0, max: 1 });
  let acc = 0;
  for (const [k, w] of entries) {
    acc += w;
    if (r <= acc) return k;
  }
  return entries[entries.length - 1][0];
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

function randomWeekdayBiasedDate(): Date {
  // Pick a uniformly random timestamp, then if it's Mon/Fri/weekend, resample 1x
  // with 50% probability so Tue/Wed/Thu land roughly 2x the rate.
  for (let attempt = 0; attempt < 3; attempt++) {
    const t = faker.number.int({
      min: WINDOW_START.getTime(),
      max: WINDOW_END.getTime(),
    });
    const d = new Date(t);
    const dow = d.getUTCDay(); // 0=Sun ... 2=Tue 3=Wed 4=Thu
    const seasonMult = MONTH_SEASON_MULT[d.getUTCMonth() + 1] ?? 1;
    const weekdayPref = dow === 2 || dow === 3 || dow === 4 ? 1.0 : 0.5;
    const accept = seasonMult * weekdayPref;
    if (faker.number.float({ min: 0, max: 1.4 }) <= accept) return d;
  }
  return new Date(
    faker.number.int({
      min: WINDOW_START.getTime(),
      max: WINDOW_END.getTime(),
    }),
  );
}

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function buildEmployees(catalog: RealFlight[]): Employee[] {
  // Hub weights from catalog origin frequency.
  const originCounts = new Map<string, number>();
  catalog.forEach((f) => {
    originCounts.set(f.origin, (originCounts.get(f.origin) ?? 0) + 1);
  });
  const hubs = [...originCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20) // top 20 hubs
    .map(([iata]) => iata);

  const employees: Employee[] = [];
  let employeeCounter = 1;
  for (const dept of DEPARTMENTS) {
    const count = DEPT_HEADCOUNT[dept];
    for (let i = 0; i < count; i++) {
      const home = faker.helpers.arrayElement(hubs);
      employees.push({
        employee_id: `E${String(employeeCounter).padStart(4, '0')}`,
        employee_name: `${faker.person.firstName()} ${faker.person.lastName()}`,
        department: dept,
        home_airport: home,
      });
      employeeCounter++;
    }
  }
  return employees;
}

function buildEmployeeTripBudget(employees: Employee[]): number[] {
  // Allocate NUM_TRIPS across employees proportional to dept volume mult + noise.
  const rawWeights = employees.map((e) => {
    const base = DEPT_VOLUME_MULT[e.department];
    const noise = faker.number.float({ min: 0.5, max: 1.5 });
    return base * noise;
  });
  const total = rawWeights.reduce((s, w) => s + w, 0);
  // Floor and redistribute remainder.
  const budget = rawWeights.map((w) => Math.floor((w / total) * NUM_TRIPS));
  let allocated = budget.reduce((s, n) => s + n, 0);
  // Distribute leftover to highest-weight employees.
  const order = rawWeights
    .map((w, i) => [i, w] as [number, number])
    .sort((a, b) => b[1] - a[1]);
  let idx = 0;
  while (allocated < NUM_TRIPS) {
    budget[order[idx % order.length][0]]++;
    allocated++;
    idx++;
  }
  return budget;
}

function pickFlightForEmployee(
  employee: Employee,
  catalog: RealFlight[],
  byOrigin: Map<string, RealFlight[]>,
): RealFlight {
  const homeFlights = byOrigin.get(employee.home_airport) ?? [];
  const useHome = homeFlights.length > 0 && faker.number.float({ min: 0, max: 1 }) < 0.7;
  if (useHome) {
    return faker.helpers.arrayElement(homeFlights);
  }
  return faker.helpers.arrayElement(catalog);
}

function main() {
  faker.seed(42);

  const catalog = JSON.parse(readFileSync(CATALOG_PATH, 'utf-8')) as RealFlight[];
  if (!catalog.length) {
    // eslint-disable-next-line no-console
    console.error('ERROR: real_flights.json is empty');
    process.exit(1);
  }

  const byOrigin = new Map<string, RealFlight[]>();
  for (const f of catalog) {
    if (!byOrigin.has(f.origin)) byOrigin.set(f.origin, []);
    byOrigin.get(f.origin)!.push(f);
  }

  const employees = buildEmployees(catalog);
  const budget = buildEmployeeTripBudget(employees);

  const trips: RawTrip[] = [];
  let tripCounter = 1;
  for (let ei = 0; ei < employees.length; ei++) {
    const emp = employees[ei];
    const n = budget[ei];
    for (let k = 0; k < n; k++) {
      const flight = pickFlightForEmployee(emp, catalog, byOrigin);
      const classMix = DEPT_CLASS_MIX[emp.department];
      const classOfService = weightedPick<CabinClass>(classMix);
      const purpose = weightedPick<TripPurpose>(DEPT_PURPOSE_MIX[emp.department]);
      const bookingChannel = weightedPick<BookingChannel>(BOOKING_CHANNEL_MIX);
      const departureDate = formatDate(randomWeekdayBiasedDate());

      // Cost scaling from great-circle distance when both coords known.
      const o = AIRPORT_COORDS[flight.origin];
      const d = AIRPORT_COORDS[flight.destination];
      const distanceKm = o && d ? greatCircleKm(o, d) : 2000; // conservative default
      const baseCost = Math.max(180, distanceKm * USD_PER_KM_ECONOMY);
      const noise = faker.number.float({ min: 0.85, max: 1.25 });
      const cost = Math.round(baseCost * CLASS_COST_MULT[classOfService] * noise);

      trips.push({
        trip_id: `T${String(tripCounter).padStart(6, '0')}`,
        employee_id: emp.employee_id,
        employee_name: emp.employee_name,
        department: emp.department,
        home_airport: emp.home_airport,
        origin_iata: flight.origin,
        destination_iata: flight.destination,
        carrier_iata: flight.carrier,
        flight_number: flight.flight_number,
        departure_date: departureDate,
        class_of_service: classOfService,
        booking_channel: bookingChannel,
        cost_usd: cost,
        purpose,
      });
      tripCounter++;
    }
  }

  // Sort trips by date for nicer CSV inspection.
  trips.sort((a, b) => a.departure_date.localeCompare(b.departure_date));

  writeCsv<RawTrip>(OUT_TRIPS, trips, [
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
  ] as (keyof RawTrip)[]);

  writeCsv<Employee>(OUT_EMPLOYEES, employees, [
    'employee_id',
    'employee_name',
    'department',
    'home_airport',
  ] as (keyof Employee)[]);

  // eslint-disable-next-line no-console
  console.log(
    `Wrote ${trips.length} trips to ${OUT_TRIPS} and ${employees.length} employees to ${OUT_EMPLOYEES}`,
  );
}

main();
