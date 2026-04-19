import tripsFixture from './trips-fixture.json';
import type {
  EnrichedTrip,
  KpiResponse,
  DepartmentBreakdown,
  TimeSeriesPoint,
  TopRoute,
} from '@/lib/types';

export const fixtureTrips = tripsFixture as EnrichedTrip[];

/** True when USE_MOCK_DATA=1 — agents B and C should check this before hitting Snowflake. */
export function useMockData(): boolean {
  return process.env.USE_MOCK_DATA === '1';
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
    const byRoute = new Map<string, { flights: number; total: number }>();
    for (const t of fixtureTrips) {
      const key = `${t.origin_iata}-${t.destination_iata}`;
      const r = byRoute.get(key) ?? { flights: 0, total: 0 };
      r.flights += 1;
      r.total += t.emissions_kg_co2e;
      byRoute.set(key, r);
    }
    const totalAll = fixtureTrips.reduce((s, t) => s + t.emissions_kg_co2e, 0);
    return Array.from(byRoute.entries())
      .map(([key, r]) => {
        const [origin, destination] = key.split('-');
        return {
          origin,
          destination,
          flights: r.flights,
          total_kg: +r.total.toFixed(1),
          pct_of_total: +((r.total / totalAll) * 100).toFixed(1),
        };
      })
      .sort((a, b) => b.total_kg - a.total_kg)
      .slice(0, limit);
  },
};
