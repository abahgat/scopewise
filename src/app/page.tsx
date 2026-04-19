"use client";

import { useEffect, useState } from "react";
import { ChatDrawer } from "@/components/chat-drawer";
import { DepartmentChart } from "@/components/department-chart";
import { EmissionsTimeline } from "@/components/emissions-timeline";
import { KpiCards } from "@/components/kpi-cards";
import { SiteHeader } from "@/components/site-header";
import { TopRoutesTable } from "@/components/top-routes-table";
import { fixtureAggregations } from "@/lib/mocks/fixture-helpers";
import type {
  DepartmentBreakdown,
  KpiResponse,
  TimeSeriesPoint,
  TopRoute,
} from "@/lib/types";

type DashboardState = {
  kpis: KpiResponse | null;
  departments: DepartmentBreakdown | null;
  timeseries: TimeSeriesPoint[] | null;
  topRoutes: TopRoute[] | null;
  usingFallback: boolean;
};

async function fetchOrFallback<T>(url: string, fallback: () => T): Promise<{ data: T; ok: boolean }> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const json = (await res.json()) as T;
    return { data: json, ok: true };
  } catch {
    return { data: fallback(), ok: false };
  }
}

export default function Home() {
  const [state, setState] = useState<DashboardState>({
    kpis: null,
    departments: null,
    timeseries: null,
    topRoutes: null,
    usingFallback: false,
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [kpis, departments, timeseries, topRoutes] = await Promise.all([
        fetchOrFallback<KpiResponse>(
          "/api/dashboard/kpis",
          () => fixtureAggregations.kpis()
        ),
        fetchOrFallback<DepartmentBreakdown>(
          "/api/dashboard/departments",
          () => fixtureAggregations.departmentBreakdown()
        ),
        fetchOrFallback<TimeSeriesPoint[]>(
          "/api/dashboard/timeseries",
          () => fixtureAggregations.timeseries()
        ),
        fetchOrFallback<TopRoute[]>(
          "/api/dashboard/top-routes?limit=10",
          () => fixtureAggregations.topRoutes(10)
        ),
      ]);

      if (cancelled) return;
      const usingFallback = !kpis.ok || !departments.ok || !timeseries.ok || !topRoutes.ok;
      setState({
        kpis: kpis.data,
        departments: departments.data,
        timeseries: timeseries.data,
        topRoutes: topRoutes.data,
        usingFallback,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <SiteHeader />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {/* Hero */}
        <section className="mb-10">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                Earth Day 2026 · Scope 3 Cat 6
              </span>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-4xl">
                Corporate flight emissions, grounded in real numbers.
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-zinc-600 dark:text-zinc-300 sm:text-base">
                Synthetic corporate trips, enriched with Google&apos;s{" "}
                <a
                  className="underline decoration-emerald-500/60 decoration-2 underline-offset-2 hover:text-emerald-700 dark:hover:text-emerald-400"
                  href="https://developers.google.com/travel/impact-model"
                  target="_blank"
                  rel="noreferrer"
                >
                  Travel Impact Model
                </a>
                . Every number on this page is a specific-flight TIM estimate — no fallbacks.
              </p>
            </div>
            {state.usingFallback && (
              <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
                Showing fixture data — live API unavailable
              </div>
            )}
          </div>
        </section>

        {/* KPIs */}
        <section className="mb-10">
          <KpiCards data={state.kpis} />
        </section>

        {/* Department + Timeline */}
        <section className="mb-10 grid grid-cols-1 gap-6 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <DepartmentChart data={state.departments} />
          </div>
          <div className="lg:col-span-3">
            <EmissionsTimeline data={state.timeseries} />
          </div>
        </section>

        {/* Top routes */}
        <section className="mb-14">
          <TopRoutesTable data={state.topRoutes} />
        </section>

        {/* Footer note */}
        <footer className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-zinc-200 pt-6 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400 sm:flex-row">
          <span>
            Data stored in Snowflake · Emissions from Google TIM · Chat agent: Gemini 2.0 Flash
          </span>
          <span>
            ScopeWise &middot; DEV.to Earth Day Weekend Challenge 2026
          </span>
        </footer>
      </main>

      <ChatDrawer />
    </>
  );
}
