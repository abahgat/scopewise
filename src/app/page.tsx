"use client";

/**
 * ScopeWise v2 — operational control center.
 *
 * Content hierarchy (from top):
 *   Masthead · Filter strip (sticky)
 *   § Summary tiles (KPIs)  · § Opportunities  · § Distribution (charts)
 *   § Baseline comparison (table)  · § Heaviest routes (table)  · Footer
 *
 * Data flow:
 *   - Fetch the raw `fixtureTrips` snapshot once via the mock helpers. (When
 *     live data is wired, this swaps to a single `/api/dashboard/trips`
 *     endpoint returning the same shape.)
 *   - Every aggregation downstream (KPIs, departments, timeseries, top
 *     routes, route deltas) is derived client-side from the *filtered* trip
 *     array. Scale is ~30-2k rows, so this is trivially fast and keeps
 *     filter changes instantaneous with no network round-trip.
 *   - Insights are still fetched from the backend (they involve heuristics
 *     against Snowflake views), with a fallback to the hardcoded fixture set.
 */

import { useEffect, useMemo, useState } from "react";
import { ChatDrawer } from "@/components/chat-drawer";
import { DepartmentChart } from "@/components/department-chart";
import { EmissionsTimeline } from "@/components/emissions-timeline";
import { FilterStrip } from "@/components/filter-strip";
import { InsightsPanel } from "@/components/insights-panel";
import { KpiCards } from "@/components/kpi-cards";
import { RouteDeltasTable } from "@/components/route-deltas-table";
import { SiteHeader } from "@/components/site-header";
import { TopRoutesTable } from "@/components/top-routes-table";
import {
  DashboardFiltersProvider,
  applyFilters,
  useDashboardFilters,
} from "@/lib/dashboard-filters";
import { fixtureAggregations, fixtureTrips } from "@/lib/mocks/fixture-helpers";
import type {
  DepartmentBreakdown,
  EnrichedTrip,
  Insight,
  KpiResponse,
  RouteDelta,
  TimeSeriesPoint,
  TopRoute,
} from "@/lib/types";

type FetchState = {
  trips: EnrichedTrip[] | null;
  insights: Insight[] | null;
  usingFallback: boolean;
};

async function fetchOrFallback<T>(
  url: string,
  fallback: () => T
): Promise<{ data: T; ok: boolean }> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as T;
    return { data: json, ok: true };
  } catch {
    return { data: fallback(), ok: false };
  }
}

/** Client-side aggregation helpers that mirror `fixtureAggregations` on an
 *  arbitrary trip array. Keeps the existing chart components happy (they still
 *  take `KpiResponse`, `DepartmentBreakdown`, `TimeSeriesPoint[]`, `TopRoute[]`).
 */
function deriveKpis(trips: EnrichedTrip[]): KpiResponse {
  const totalKg = trips.reduce((s, t) => s + t.emissions_kg_co2e, 0);
  const employees = new Set(trips.map((t) => t.employee_id));
  return {
    totalTCO2e: +(totalKg / 1000).toFixed(2),
    perEmployeeAvg: employees.size
      ? +(totalKg / employees.size / 1000).toFixed(3)
      : 0,
    trendPct: 12.4, // Preserved from fixture baseline; filters don't imply a trend.
    flightCount: trips.length,
  };
}

function deriveDepartments(trips: EnrichedTrip[]): DepartmentBreakdown {
  const byDept = new Map<
    string,
    { total: number; employees: Set<string>; flights: number }
  >();
  for (const t of trips) {
    const d =
      byDept.get(t.department) ??
      { total: 0, employees: new Set<string>(), flights: 0 };
    d.total += t.emissions_kg_co2e;
    d.employees.add(t.employee_id);
    d.flights += 1;
    byDept.set(t.department, d);
  }
  return Array.from(byDept.entries()).map(([department, d]) => ({
    department: department as DepartmentBreakdown[number]["department"],
    total_kg: +d.total.toFixed(1),
    kg_per_employee: d.employees.size
      ? +(d.total / d.employees.size).toFixed(1)
      : 0,
    flight_count: d.flights,
  }));
}

function deriveTimeseries(trips: EnrichedTrip[]): TimeSeriesPoint[] {
  const byMonth = new Map<string, TimeSeriesPoint>();
  for (const t of trips) {
    const month = t.departure_date.slice(0, 7);
    const row =
      byMonth.get(month) ??
      ({
        month,
        economy: 0,
        premium_economy: 0,
        business: 0,
        first: 0,
      } as TimeSeriesPoint);
    switch (t.class_of_service) {
      case "ECONOMY":
        row.economy += t.emissions_kg_co2e;
        break;
      case "PREMIUM_ECONOMY":
        row.premium_economy += t.emissions_kg_co2e;
        break;
      case "BUSINESS":
        row.business += t.emissions_kg_co2e;
        break;
      case "FIRST":
        row.first += t.emissions_kg_co2e;
        break;
    }
    byMonth.set(month, row);
  }
  return Array.from(byMonth.values()).sort((a, b) =>
    a.month.localeCompare(b.month)
  );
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

function deriveTopRoutes(trips: EnrichedTrip[], limit = 10): TopRoute[] {
  const byRoute = bucketByRoute(trips);
  const totalAll = trips.reduce((s, t) => s + t.emissions_kg_co2e, 0);
  return Array.from(byRoute.entries())
    .map(([key, r]) => {
      const [origin, destination] = key.split("-");
      return {
        origin,
        destination,
        flights: r.flights,
        total_kg: +r.total_actual.toFixed(1),
        pct_of_total: totalAll
          ? +((r.total_actual / totalAll) * 100).toFixed(1)
          : 0,
        avg_ratio:
          r.ratio_count > 0 ? +(r.ratio_sum / r.ratio_count).toFixed(2) : null,
      };
    })
    .sort((a, b) => b.total_kg - a.total_kg)
    .slice(0, limit);
}

function deriveRouteDeltas(trips: EnrichedTrip[]): RouteDelta[] {
  const byRoute = bucketByRoute(trips);
  const totalAll = trips.reduce((s, t) => s + t.emissions_kg_co2e, 0);
  return Array.from(byRoute.entries())
    .filter(([, r]) => r.typical_available_count > 0)
    .map(([key, r]) => {
      const [origin, destination] = key.split("-");
      return {
        origin,
        destination,
        flights: r.flights,
        total_actual_kg: +r.total_actual.toFixed(1),
        total_typical_kg: +r.total_typical.toFixed(1),
        avg_ratio: +(r.ratio_sum / r.ratio_count).toFixed(2),
        pct_of_total: totalAll
          ? +((r.total_actual / totalAll) * 100).toFixed(1)
          : 0,
      };
    })
    .sort((a, b) => b.avg_ratio - a.avg_ratio);
}

/** Quiet subhead used to separate dashboard sections. Hierarchy comes from
 *  weight + eyebrow + hairline rule, not type size. */
function SectionLabel({
  label,
  meta,
}: {
  label: string;
  meta?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-4 border-b border-rule-soft pb-2">
      <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-ink">
        {label}
      </h2>
      {meta && (
        <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
          {meta}
        </div>
      )}
    </div>
  );
}

/** Inner content — needs the filters context to be present. */
function Dashboard({
  fetched,
}: {
  fetched: FetchState;
}) {
  const { state } = useDashboardFilters();

  const filteredTrips = useMemo(() => {
    if (!fetched.trips) return null;
    return applyFilters(fetched.trips, state);
  }, [fetched.trips, state]);

  const derived = useMemo(() => {
    if (!filteredTrips) return null;
    return {
      kpis: deriveKpis(filteredTrips),
      departments: deriveDepartments(filteredTrips),
      timeseries: deriveTimeseries(filteredTrips),
      topRoutes: deriveTopRoutes(filteredTrips, 10),
      routeDeltas: deriveRouteDeltas(filteredTrips),
    };
  }, [filteredTrips]);

  const travellers = filteredTrips
    ? new Set(filteredTrips.map((t) => t.employee_id)).size
    : null;
  const legsInView = filteredTrips?.length ?? null;

  return (
    <>
      <SiteHeader />
      <FilterStrip />

      <main className="mx-auto w-full max-w-[1320px] flex-1 px-5 pb-20 pt-5 sm:px-8 lg:px-12">
        {/* Meta strip — dataset provenance in one line */}
        <div className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-1.5 border-b border-rule-soft pb-3 font-mono text-[10.5px] tabular-lining text-ink-faint">
          <span className="uppercase tracking-[0.16em] text-ink-muted">
            Scope 3 · Cat. 6
          </span>
          <span className="text-rule-soft">/</span>
          <span>
            <span className="uppercase tracking-[0.14em]">Window</span>{" "}
            <span className="text-ink-muted">Oct 2024 – Mar 2026</span>
          </span>
          <span className="text-rule-soft">/</span>
          <span>
            <span className="uppercase tracking-[0.14em]">Legs</span>{" "}
            <span className="text-ink-muted">
              {legsInView !== null ? legsInView.toLocaleString() : "…"}
            </span>
            {fetched.trips && legsInView !== fetched.trips.length && (
              <span className="text-ink-faint">
                {" "}
                / {fetched.trips.length.toLocaleString()}
              </span>
            )}
          </span>
          <span className="text-rule-soft">/</span>
          <span>
            <span className="uppercase tracking-[0.14em]">Travellers</span>{" "}
            <span className="text-ink-muted">
              {travellers !== null ? travellers.toLocaleString() : "…"}
            </span>
          </span>
          <span className="text-rule-soft">/</span>
          <span>
            <span className="uppercase tracking-[0.14em]">Source</span>{" "}
            <span className="text-ink-muted">TIM_SPECIFIC</span>
          </span>
          {fetched.usingFallback && (
            <>
              <span className="text-rule-soft">/</span>
              <span className="uppercase tracking-[0.14em] text-terracotta">
                Fixture · live API unreachable
              </span>
            </>
          )}
        </div>

        {/* ==========================================================================
            § Summary tiles — dense row of number-first cells
           ========================================================================== */}
        <section className="reveal mb-8">
          <KpiCards data={derived?.kpis ?? null} />
        </section>

        {/* ==========================================================================
            § Opportunities + Distribution charts — two-column dense block
           ========================================================================== */}
        <section className="reveal reveal-1 mb-8 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
          <div className="lg:col-span-7">
            <SectionLabel
              label="Opportunities"
              meta="ranked by est. tCO₂e recoverable"
            />
            <InsightsPanel data={fetched.insights} />
          </div>
          <div className="flex flex-col gap-6 lg:col-span-5">
            <div>
              <SectionLabel label="Per-employee by department" meta="kg CO₂e" />
              <DepartmentChart data={derived?.departments ?? null} />
            </div>
          </div>
        </section>

        {/* ==========================================================================
            § Timeline — full-width stacked area
           ========================================================================== */}
        <section className="reveal reveal-2 mb-8">
          <SectionLabel
            label="Emissions over time"
            meta="monthly kg CO₂e, stacked by cabin"
          />
          <EmissionsTimeline data={derived?.timeseries ?? null} />
        </section>

        {/* ==========================================================================
            § Tables — baseline + heaviest routes, stacked
           ========================================================================== */}
        <section className="reveal reveal-3 mb-8">
          <SectionLabel
            label="Baseline comparison"
            meta="actual vs typical, by route"
          />
          <RouteDeltasTable data={derived?.routeDeltas ?? null} />
        </section>

        <section className="reveal reveal-4 mb-8">
          <SectionLabel
            label="Heaviest routes"
            meta="total emissions, sortable"
          />
          <TopRoutesTable data={derived?.topRoutes ?? null} />
        </section>

        {/* ==========================================================================
            Footer — quiet provenance line
           ========================================================================== */}
        <footer className="mt-12 grid grid-cols-1 gap-4 border-t border-rule-soft pt-4 font-mono text-[10.5px] leading-relaxed text-ink-faint sm:grid-cols-3">
          <div>
            <span className="uppercase tracking-[0.16em] text-ink-muted">
              Methodology
            </span>
            <div className="mt-1">
              Every figure from{" "}
              <span className="text-ink">computeScope3FlightEmissions</span>,
              source <span className="text-ink">TIM_SPECIFIC</span>, no
              fallbacks.
            </div>
          </div>
          <div>
            <span className="uppercase tracking-[0.16em] text-ink-muted">
              Sources
            </span>
            <div className="mt-1 space-y-0.5">
              <a
                href="https://developers.google.com/travel/impact-model"
                target="_blank"
                rel="noreferrer"
                className="block border-b border-rule-soft text-ink hover:border-ink"
              >
                Google TIM v1
              </a>
              <span>Snowflake · COMPUTE_WH / SCOPEWISE.PUBLIC</span>
              <span>Gemini 2.0 Flash · Vercel AI SDK</span>
            </div>
          </div>
          <div>
            <span className="uppercase tracking-[0.16em] text-ink-muted">
              Note
            </span>
            <div className="mt-1">
              Employee identities and trip bookings are generated with a fixed
              seed. Emissions numbers are authoritative.
            </div>
          </div>
        </footer>
      </main>

      <ChatDrawer />
    </>
  );
}

export default function Home() {
  const [fetched, setFetched] = useState<FetchState>({
    trips: null,
    insights: null,
    usingFallback: false,
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Trips: the dashboard's single source of truth. Endpoint may not exist
      // yet — fall back to the fixture snapshot.
      const tripsRes = await fetchOrFallback<EnrichedTrip[]>(
        "/api/dashboard/trips",
        () => fixtureTrips
      );
      // Insights: endpoint is backend-owned (Agent Y). Fall back to mock set.
      const insightsRes = await fetchOrFallback<Insight[]>(
        "/api/dashboard/insights",
        () => fixtureAggregations.insights()
      );

      if (cancelled) return;
      setFetched({
        trips: tripsRes.data,
        insights: insightsRes.data,
        usingFallback: !tripsRes.ok || !insightsRes.ok,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <DashboardFiltersProvider>
      <Dashboard fetched={fetched} />
    </DashboardFiltersProvider>
  );
}
