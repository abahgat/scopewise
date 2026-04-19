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
        fetchOrFallback<KpiResponse>("/api/dashboard/kpis", () => fixtureAggregations.kpis()),
        fetchOrFallback<DepartmentBreakdown>("/api/dashboard/departments", () =>
          fixtureAggregations.departmentBreakdown()
        ),
        fetchOrFallback<TimeSeriesPoint[]>("/api/dashboard/timeseries", () =>
          fixtureAggregations.timeseries()
        ),
        fetchOrFallback<TopRoute[]>("/api/dashboard/top-routes?limit=10", () =>
          fixtureAggregations.topRoutes(10)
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

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-6 pb-24 pt-10 sm:px-10 lg:px-14">
        {/* ==========================================================================
            Standfirst — the editorial opening: tiny eyebrow, big italic thesis
           ========================================================================== */}
        <section className="reveal grid grid-cols-1 gap-10 pb-14 lg:grid-cols-[minmax(0,0.35fr)_minmax(0,1fr)] lg:gap-16">
          <aside className="flex flex-col gap-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.24em] text-moss">
              Cover Feature · Scope 3 · Cat. 6
            </span>
            <div className="flex flex-col gap-1 font-mono text-[10px] uppercase tracking-[0.22em] text-ink-faint">
              <span>Reporting window</span>
              <span className="text-ink-muted tabular-lining">Oct 2024 — Mar 2026</span>
            </div>
            <div className="flex flex-col gap-1 font-mono text-[10px] uppercase tracking-[0.22em] text-ink-faint">
              <span>Methodology</span>
              <span className="text-ink-muted">computeScope3FlightEmissions</span>
            </div>
            {state.usingFallback && (
              <div className="mt-2 border-l-2 border-terracotta bg-paper-soft px-2.5 py-2 font-mono text-[10px] uppercase tracking-wider text-terracotta">
                Fixture data · live API unreachable
              </div>
            )}
          </aside>

          <div>
            <h1 className="font-display text-[clamp(2.5rem,5vw,4.25rem)] leading-[1.02] tracking-tight text-ink">
              A ledger of{" "}
              <span className="italic text-moss">every flight</span> this
              <br className="hidden sm:inline" />
              company has booked, and what each one costs the atmosphere.
            </h1>
            <p className="mt-6 max-w-[64ch] font-display text-xl italic leading-snug text-ink-muted">
              The trips below are synthetic. The emissions attached to them are not —
              every kilogram was returned by Google&apos;s Travel Impact Model under its
              specific-flight contract, with no fallback tiers.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-4 font-mono text-[11px] uppercase tracking-[0.2em] text-ink-faint">
              <span>2,000 legs</span>
              <span className="text-rule-soft">·</span>
              <span>180 travellers</span>
              <span className="text-rule-soft">·</span>
              <span>365 flight numbers</span>
              <span className="text-rule-soft">·</span>
              <span>42 carriers</span>
            </div>
          </div>
        </section>

        <div className="rule-double-top" />

        {/* ==========================================================================
            § I — Headline numbers
           ========================================================================== */}
        <section className="py-14">
          <header className="mb-10 flex items-baseline gap-4">
            <span className="font-display text-3xl italic text-terracotta">§ I</span>
            <h2 className="font-display text-2xl text-ink">Headline figures</h2>
            <span className="flex-1 h-px bg-rule" />
          </header>
          <KpiCards data={state.kpis} />
        </section>

        <div className="rule-top" />

        {/* ==========================================================================
            § II — Breakdown + timeline, asymmetric two-column
           ========================================================================== */}
        <section className="py-14">
          <header className="mb-10 flex items-baseline gap-4">
            <span className="font-display text-3xl italic text-terracotta">§ II</span>
            <h2 className="font-display text-2xl text-ink">Where the emissions concentrate</h2>
            <span className="flex-1 h-px bg-rule" />
          </header>

          <div className="reveal reveal-3 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-5">
              <DepartmentChart data={state.departments} />
            </div>
            <div className="lg:col-span-7">
              <EmissionsTimeline data={state.timeseries} />
            </div>
          </div>
        </section>

        <div className="rule-top" />

        {/* ==========================================================================
            § III — Routes ledger
           ========================================================================== */}
        <section className="py-14">
          <header className="mb-10 flex items-baseline gap-4">
            <span className="font-display text-3xl italic text-terracotta">§ III</span>
            <h2 className="font-display text-2xl text-ink">The heaviest routes</h2>
            <span className="flex-1 h-px bg-rule" />
          </header>
          <div className="reveal reveal-4">
            <TopRoutesTable data={state.topRoutes} />
          </div>
        </section>

        <div className="rule-double-top" />

        {/* ==========================================================================
            Colophon — provenance & sources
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
