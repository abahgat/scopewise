"use client";

/**
 * Sticky-below-masthead filter strip. Editorial pill chips, hairline borders,
 * matches the cream-ink palette. Controls feed into DashboardFiltersContext
 * and thus re-derive every downstream aggregation client-side.
 */

import {
  useDashboardFilters,
  type DateRangePreset,
} from "@/lib/dashboard-filters";
import type { CabinClass, Department } from "@/lib/types";

const DEPTS: Department[] = [
  "SALES",
  "ENGINEERING",
  "EXEC",
  "MARKETING",
  "OPERATIONS",
  "FINANCE",
];

const DEPT_LABELS: Record<Department, string> = {
  SALES: "Sales",
  ENGINEERING: "Engineering",
  EXEC: "Executive",
  MARKETING: "Marketing",
  OPERATIONS: "Operations",
  FINANCE: "Finance",
};

const CABINS: CabinClass[] = ["ECONOMY", "PREMIUM_ECONOMY", "BUSINESS", "FIRST"];

const CABIN_LABELS: Record<CabinClass, string> = {
  ECONOMY: "Economy",
  PREMIUM_ECONOMY: "Premium",
  BUSINESS: "Business",
  FIRST: "First",
};

const DATE_PRESETS: { key: DateRangePreset; label: string }[] = [
  { key: "30d", label: "30d" },
  { key: "90d", label: "90d" },
  { key: "12mo", label: "12mo" },
  { key: "all", label: "All" },
];

function Chip({
  active,
  onClick,
  children,
  title,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`inline-flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.18em] transition ${
        active
          ? "border-ink bg-ink text-paper"
          : "border-rule-soft bg-paper text-ink-muted hover:border-ink hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

export function FilterStrip() {
  const {
    state,
    toggleDept,
    toggleCabin,
    setDateRange,
    reset,
    activeCount,
  } = useDashboardFilters();

  return (
    <div className="sticky top-[64px] z-20 -mx-6 mb-0 border-y border-rule-soft bg-paper/95 px-6 py-3 backdrop-blur-sm sm:-mx-10 sm:px-10 lg:-mx-14 lg:px-14">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        {/* Label */}
        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-ink-faint">
          Filter
        </span>

        {/* Department pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="hidden font-mono text-[9px] uppercase tracking-[0.2em] text-ink-faint sm:inline">
            Dept
          </span>
          {DEPTS.map((d) => (
            <Chip
              key={d}
              active={state.depts.has(d)}
              onClick={() => toggleDept(d)}
            >
              {DEPT_LABELS[d]}
            </Chip>
          ))}
        </div>

        {/* Date range segmented */}
        <div className="flex items-center gap-1.5">
          <span className="hidden font-mono text-[9px] uppercase tracking-[0.2em] text-ink-faint sm:inline">
            Window
          </span>
          <div className="inline-flex border border-rule-soft">
            {DATE_PRESETS.map((p, i) => {
              const active = state.dateRange === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setDateRange(p.key)}
                  className={`px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.18em] transition ${
                    i > 0 ? "border-l border-rule-soft" : ""
                  } ${
                    active
                      ? "bg-ink text-paper"
                      : "bg-paper text-ink-muted hover:text-ink"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Cabin pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="hidden font-mono text-[9px] uppercase tracking-[0.2em] text-ink-faint sm:inline">
            Cabin
          </span>
          {CABINS.map((c) => (
            <Chip
              key={c}
              active={state.cabins.has(c)}
              onClick={() => toggleCabin(c)}
            >
              {CABIN_LABELS[c]}
            </Chip>
          ))}
        </div>

        {/* Spacer + status */}
        <div className="ml-auto flex items-center gap-4 font-mono text-[10px] uppercase tracking-[0.22em]">
          <span
            className={
              activeCount > 0 ? "text-terracotta tabular-lining" : "text-ink-faint"
            }
          >
            {activeCount === 0
              ? "No filters"
              : `${activeCount} filter${activeCount === 1 ? "" : "s"} active`}
          </span>
          <button
            type="button"
            onClick={reset}
            disabled={activeCount === 0}
            className="border-b border-dotted border-rule-soft text-ink-muted transition hover:border-ink hover:text-ink disabled:cursor-default disabled:opacity-40 disabled:hover:border-rule-soft disabled:hover:text-ink-muted"
          >
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}
