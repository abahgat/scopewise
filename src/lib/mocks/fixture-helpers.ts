import tripsFixture from './trips-fixture.json';
import type {
  EnrichedTrip,
  KpiResponse,
  DepartmentBreakdown,
  TimeSeriesPoint,
  TopRoute,
  RouteDelta,
  TripDelta,
  Insight,
} from '@/lib/types';

export const fixtureTrips = tripsFixture as EnrichedTrip[];

/** True when USE_MOCK_DATA=1 — agents B and C should check this before hitting Snowflake. */
export function useMockData(): boolean {
  return process.env.USE_MOCK_DATA === '1';
}

type RouteBucket = {
  flights: number;
  total_actual: number;
  total_typical: number;
  typical_available_count: number;
  ratio_sum: number;
  ratio_count: number;
};

function bucketByRoute(trips: EnrichedTrip[]): Map<string, RouteBucket> {
  const byRoute = new Map<string, RouteBucket>();
  for (const t of trips) {
    const key = `${t.origin_iata}-${t.destination_iata}`;
    const b =
      byRoute.get(key) ??
      ({
        flights: 0,
        total_actual: 0,
        total_typical: 0,
        typical_available_count: 0,
        ratio_sum: 0,
        ratio_count: 0,
      } as RouteBucket);
    b.flights += 1;
    b.total_actual += t.emissions_kg_co2e;
    const typical = t.typical_emissions_kg_co2e ?? null;
    if (typical && typical > 0) {
      b.total_typical += typical;
      b.typical_available_count += 1;
      b.ratio_sum += t.emissions_kg_co2e / typical;
      b.ratio_count += 1;
    }
    byRoute.set(key, b);
  }
  return byRoute;
}

/** Minimal fixture-backed aggregations so the dashboard renders end-to-end without Snowflake. */
export const fixtureAggregations = {
  kpis(): KpiResponse {
    const totalKg = fixtureTrips.reduce((s, t) => s + t.emissions_kg_co2e, 0);
    const employees = new Set(fixtureTrips.map((t) => t.employee_id));
    return {
      totalTCO2e: +(totalKg / 1000).toFixed(2),
      perEmployeeAvg: +(totalKg / employees.size / 1000).toFixed(3),
      trendPct: 12.4,
      flightCount: fixtureTrips.length,
    };
  },

  departmentBreakdown(): DepartmentBreakdown {
    const byDept = new Map<string, { total: number; employees: Set<string>; flights: number }>();
    for (const t of fixtureTrips) {
      const d = byDept.get(t.department) ?? { total: 0, employees: new Set(), flights: 0 };
      d.total += t.emissions_kg_co2e;
      d.employees.add(t.employee_id);
      d.flights += 1;
      byDept.set(t.department, d);
    }
    return Array.from(byDept.entries()).map(([department, d]) => ({
      department: department as DepartmentBreakdown[number]['department'],
      total_kg: +d.total.toFixed(1),
      kg_per_employee: +(d.total / d.employees.size).toFixed(1),
      flight_count: d.flights,
    }));
  },

  timeseries(): TimeSeriesPoint[] {
    const byMonth = new Map<string, TimeSeriesPoint>();
    for (const t of fixtureTrips) {
      const month = t.departure_date.slice(0, 7);
      const row =
        byMonth.get(month) ??
        ({ month, economy: 0, premium_economy: 0, business: 0, first: 0 } as TimeSeriesPoint);
      switch (t.class_of_service) {
        case 'ECONOMY':
          row.economy += t.emissions_kg_co2e;
          break;
        case 'PREMIUM_ECONOMY':
          row.premium_economy += t.emissions_kg_co2e;
          break;
        case 'BUSINESS':
          row.business += t.emissions_kg_co2e;
          break;
        case 'FIRST':
          row.first += t.emissions_kg_co2e;
          break;
      }
      byMonth.set(month, row);
    }
    return Array.from(byMonth.values()).sort((a, b) => a.month.localeCompare(b.month));
  },

  topRoutes(limit = 10): TopRoute[] {
    const byRoute = bucketByRoute(fixtureTrips);
    const totalAll = fixtureTrips.reduce((s, t) => s + t.emissions_kg_co2e, 0);
    return Array.from(byRoute.entries())
      .map(([key, r]) => {
        const [origin, destination] = key.split('-');
        return {
          origin,
          destination,
          flights: r.flights,
          total_kg: +r.total_actual.toFixed(1),
          pct_of_total: +((r.total_actual / totalAll) * 100).toFixed(1),
          avg_ratio: r.ratio_count > 0 ? +(r.ratio_sum / r.ratio_count).toFixed(2) : null,
        };
      })
      .sort((a, b) => b.total_kg - a.total_kg)
      .slice(0, limit);
  },

  routeDeltas(): RouteDelta[] {
    const byRoute = bucketByRoute(fixtureTrips);
    const totalAll = fixtureTrips.reduce((s, t) => s + t.emissions_kg_co2e, 0);
    return Array.from(byRoute.entries())
      .filter(([, r]) => r.typical_available_count > 0)
      .map(([key, r]) => {
        const [origin, destination] = key.split('-');
        return {
          origin,
          destination,
          flights: r.flights,
          total_actual_kg: +r.total_actual.toFixed(1),
          total_typical_kg: +r.total_typical.toFixed(1),
          avg_ratio: +(r.ratio_sum / r.ratio_count).toFixed(2),
          pct_of_total: +((r.total_actual / totalAll) * 100).toFixed(1),
        };
      })
      .sort((a, b) => b.avg_ratio - a.avg_ratio);
  },

  flightDeltas(limit = 10): TripDelta[] {
    return fixtureTrips
      .map((t) => {
        const typical = t.typical_emissions_kg_co2e ?? null;
        const ratio = typical && typical > 0 ? +(t.emissions_kg_co2e / typical).toFixed(2) : null;
        return { ...t, typical_emissions_kg_co2e: typical, ratio } as TripDelta;
      })
      .filter((t) => t.ratio !== null)
      .sort((a, b) => (b.ratio ?? 0) - (a.ratio ?? 0))
      .slice(0, limit);
  },

  /**
   * Hardcoded insights derived from the fixture. Mirrors the four categories the live
   * backend computes against V_ROUTE_DELTAS / V_DEPT_EMISSIONS_MONTHLY with the same
   * heuristics — kept in-sync by hand so the mock demo matches the live shape.
   */
  insights(): Insight[] {
    const totalKg = fixtureTrips.reduce((s, t) => s + t.emissions_kg_co2e, 0);
    const totalTco2e = totalKg / 1000;
    const raw: Omit<Insight, 'impact_pct'>[] = [
      {
        id: 'ins-jfk-lhr-cabin-mix',
        category: 'HIGH_RATIO_ROUTE',
        title: 'JFK ↔ LHR running 2.5× the cabin-agnostic baseline',
        narrative:
          '8 flights on this pair average 2.5× typical emissions — driven by FIRST bookings by EXEC and BUSINESS by SALES. Capping non-exec travel at PREMIUM_ECONOMY on routes under 8h would recover most of the gap.',
        impact_tco2e: 3.9,
        confidence: 'HIGH',
        evidence_query: 'V_ROUTE_DELTAS WHERE origin_destination IN (JFK-LHR, LHR-JFK)',
      },
      {
        id: 'ins-exec-business-overuse',
        category: 'DEPT_BUSINESS_OVERUSE',
        title: 'EXEC emissions concentrated in FIRST / BUSINESS cabins',
        narrative:
          'EXEC averages 2,200 kg/leg — more than 3× the company mean. Six of six legs this year were FIRST or BUSINESS. A BUSINESS-only policy for EXEC long-haul saves an estimated 4.8 tCO₂e annualized.',
        impact_tco2e: 4.8,
        confidence: 'HIGH',
        evidence_query: 'V_DEPT_EMISSIONS_MONTHLY GROUP BY department, class_of_service',
      },
      {
        id: 'ins-short-haul-business',
        category: 'SHORT_HAUL_UPGRADE_PATTERN',
        title: 'BUSINESS on flights under 3 hours is doubling the baseline',
        narrative:
          'SFO-LAX and JFK-ORD BUSINESS bookings (SALES, FINANCE) emit ~2× the typical. Cabin pick has almost zero comfort value on <3h legs — a policy nudge here is low-friction.',
        impact_tco2e: 1.2,
        confidence: 'MEDIUM',
        evidence_query: 'V_ROUTE_DELTAS WHERE flight_hours < 3 AND avg_ratio > 1.5',
      },
      {
        id: 'ins-sales-transcon-business',
        category: 'UNDERUSED_ECONOMY_OPPORTUNITY',
        title: 'SALES flies SFO-JFK transcon in BUSINESS by default',
        narrative:
          'Ava Chen is 100% BUSINESS on the SFO-JFK pair — four legs at ratio 2.0. PREMIUM_ECONOMY on transcon client meetings recovers ~1.0 tCO₂e/yr without affecting client-facing availability.',
        impact_tco2e: 1.0,
        confidence: 'MEDIUM',
        evidence_query:
          'V_ROUTE_DELTAS JOIN raw_trips WHERE origin_destination IN (SFO-JFK, JFK-SFO) AND department = SALES',
      },
    ];
    return raw
      .map((i) => ({ ...i, impact_pct: +((i.impact_tco2e / totalTco2e) * 100).toFixed(1) }))
      .sort((a, b) => b.impact_tco2e - a.impact_tco2e);
  },
};
