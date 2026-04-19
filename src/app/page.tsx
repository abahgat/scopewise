"use client";

/**
 * ScopeWise v2 — operational control center.
 *
 * Content hierarchy (from top):
 *   Masthead · Standfirst (one-line lede) · Filter strip (sticky)
 *   § Opportunities  · § Headline figures  · § Where the emissions concentrate
 *   § Baseline comparison  · § Heaviest routes  · Colophon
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

  return (
    <>
      <SiteHeader />

      {/* Filter strip — sticky under the masthead */}
      <FilterStrip />

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-6 pb-24 pt-8 sm:px-10 lg:px-14">
        {/* ==========================================================================
            Standfirst — condensed operator lede
           ========================================================================== */}
        <section className="reveal grid grid-cols-1 gap-10 pb-10 lg:grid-cols-[minmax(0,0.35fr)_minmax(0,1fr)] lg:gap-16">
          <aside className="flex flex-col gap-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.24em] text-moss">
              Control Centre · Scope 3 · Cat. 6
            </span>
            <div className="flex flex-col gap-1 font-mono text-[10px] uppercase tracking-[0.22em] text-ink-faint">
              <span>Reporting window</span>
              <span className="text-ink-muted tabular-lining">Oct 2024 — Mar 2026</span>
            </div>
            <div className="flex flex-col gap-1 font-mono text-[10px] uppercase tracking-[0.22em] text-ink-faint">
              <span>Methodology</span>
              <span className="text-ink-muted">computeScope3FlightEmissions</span>
            </div>
            {fetched.usingFallback && (
              <div className="mt-2 border-l-2 border-terracotta bg-paper-soft px-2.5 py-2 font-mono text-[10px] uppercase tracking-wider text-terracotta">
                Fixture data · live API unreachable
              </div>
            )}
          </aside>

          <div>
            <h1 className="font-display text-[clamp(2rem,4vw,3.25rem)] leading-[1.04] tracking-tight text-ink">
              <span className="italic text-moss">Four interventions</span>, ranked by
              impact, across a ledger of {fetched.trips?.length.toLocaleString() ?? "…"} flight legs.
            </h1>
            <div className="mt-5 flex flex-wrap items-center gap-4 font-mono text-[11px] uppercase tracking-[0.2em] text-ink-faint">
              <span>
                {filteredTrips
                  ? `${filteredTrips.length.toLocaleString()} legs in view`
                  : "…"}
              </span>
              <span className="text-rule-soft">·</span>
              <span>
                {filteredTrips
                  ? `${new Set(filteredTrips.map((t) => t.employee_id)).size} travellers`
                  : "…"}
              </span>
              <span className="text-rule-soft">·</span>
              <span>TIM_SPECIFIC · no fallbacks</span>
            </div>
          </div>
        </section>

        <div className="rule-double-top" />

        {/* ==========================================================================
            § Opportunities — insights-first, the lead block
           ========================================================================== */}
        <section className="py-12">
          <header className="mb-8 flex items-baseline gap-4">
            <span className="font-display text-3xl italic text-terracotta">§ I</span>
            <h2 className="font-display text-2xl text-ink">Opportunities</h2>
            <span className="h-px flex-1 bg-rule" />
            <span className="hidden font-display text-sm italic text-ink-muted sm:inline">
              ranked by estimated tCO₂e recoverable
            </span>
          </header>
          <div className="reveal reveal-1">
            <InsightsPanel data={fetched.insights} />
          </div>
        </section>

        <div className="rule-top" />

        {/* ==========================================================================
            § Headline figures
           ========================================================================== */}
        <section className="py-12">
          <header className="mb-8 flex items-baseline gap-4">
            <span className="font-display text-3xl italic text-terracotta">§ II</span>
            <h2 className="font-display text-2xl text-ink">Headline figures</h2>
            <span className="h-px flex-1 bg-rule" />
          </header>
          <KpiCards data={derived?.kpis ?? null} />
        </section>

        <div className="rule-top" />

        {/* ==========================================================================
            § Where the emissions concentrate — charts respect filters
           ========================================================================== */}
        <section className="py-12">
          <header className="mb-8 flex items-baseline gap-4">
            <span className="font-display text-3xl italic text-terracotta">§ III</span>
            <h2 className="font-display text-2xl text-ink">
              Where the emissions concentrate
            </h2>
            <span className="h-px flex-1 bg-rule" />
          </header>

          <div className="reveal reveal-3 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-5">
              <DepartmentChart data={derived?.departments ?? null} />
            </div>
            <div className="lg:col-span-7">
              <EmissionsTimeline data={derived?.timeseries ?? null} />
            </div>
          </div>
        </section>

        <div className="rule-top" />

        {/* ==========================================================================
            § Baseline comparison — actual vs typical
           ========================================================================== */}
        <section className="py-12">
          <header className="mb-8 flex items-baseline gap-4">
            <span className="font-display text-3xl italic text-terracotta">§ IV</span>
            <h2 className="font-display text-2xl text-ink">Baseline comparison</h2>
            <span className="h-px flex-1 bg-rule" />
          </header>
          <div className="reveal reveal-4">
            <RouteDeltasTable data={derived?.routeDeltas ?? null} />
          </div>
        </section>

        <div className="rule-top" />

        {/* ==========================================================================
            § Heaviest routes
           ========================================================================== */}
        <section className="py-12">
          <header className="mb-8 flex items-baseline gap-4">
            <span className="font-display text-3xl italic text-terracotta">§ V</span>
            <h2 className="font-display text-2xl text-ink">The heaviest routes</h2>
            <span className="h-px flex-1 bg-rule" />
          </header>
          <div className="reveal reveal-5">
            <TopRoutesTable data={derived?.topRoutes ?? null} />
          </div>
        </section>

        <div className="rule-double-top" />

        {/* ==========================================================================
            Colophon — provenance & sources (unchanged)
           ========================================================================== */}
        <footer className="grid grid-cols-1 gap-10 pt-12 text-[11px] leading-relaxed text-ink-muted sm:grid-cols-3">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-ink-faint">
              Colophon
            </span>
            <p className="mt-2 font-display text-sm italic text-ink-muted">
              Set in <span className="not-italic text-ink">Instrument Serif</span>,{" "}
              <span className="not-italic text-ink">Geist</span>, and{" "}
              <span className="not-italic text-ink">JetBrains Mono</span>. Published as part
              of the DEV.to Weekend Challenge, Earth Day edition, 2026.
            </p>
          </div>
          <div>
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-ink-faint">
              Sources
            </span>
            <ul className="mt-2 space-y-1 font-mono text-[11px] leading-normal">
              <li>
                <a
                  href="https://developers.google.com/travel/impact-model"
                  target="_blank"
                  rel="noreferrer"
                  className="border-b border-rule-soft text-ink hover:border-ink"
                >
                  Google TIM v1 · computeScope3FlightEmissions
                </a>
              </li>
              <li className="text-ink-muted">Snowflake · COMPUTE_WH / SCOPEWISE.PUBLIC</li>
              <li className="text-ink-muted">Gemini 2.0 Flash · Vercel AI SDK</li>
            </ul>
          </div>
          <div>
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-ink-faint">
              Note
            </span>
            <p className="mt-2 font-display text-sm italic text-ink-muted">
              Employee identities and trip bookings are generated with a fixed seed.
              Emissions numbers are authoritative.
            </p>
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
