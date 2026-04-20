"use client";

/**
 * Sticky-below-masthead filter strip. Quiet chips, hairline borders. Controls
 * feed into DashboardFiltersContext and thus re-derive every downstream
 * aggregation client-side.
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
  ENGINEERING: "Eng",
  EXEC: "Exec",
  MARKETING: "Marketing",
  OPERATIONS: "Ops",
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
      className={`inline-flex h-6 items-center px-2 font-mono text-[10.5px] tabular-lining transition ${
        active
          ? "bg-ink text-paper"
          : "border border-rule-soft bg-paper text-ink-muted hover:border-ink hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

function FilterGroup({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
        {label}
      </span>
      <div className="flex flex-wrap items-center gap-1">{children}</div>
    </div>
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
    <div className="sticky top-12 z-20 border-b border-rule-soft bg-paper/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1320px] flex-wrap items-center gap-x-6 gap-y-2 px-5 py-2 sm:px-8 lg:px-12">
        <FilterGroup label="Dept">
          {DEPTS.map((d) => (
            <Chip
              key={d}
              active={state.depts.has(d)}
              onClick={() => toggleDept(d)}
            >
              {DEPT_LABELS[d]}
            </Chip>
          ))}
        </FilterGroup>

        <FilterGroup label="Cabin">
          {CABINS.map((c) => (
            <Chip
              key={c}
              active={state.cabins.has(c)}
              onClick={() => toggleCabin(c)}
            >
              {CABIN_LABELS[c]}
            </Chip>
          ))}
        </FilterGroup>

        <FilterGroup label="Window">
          <div className="inline-flex border border-rule-soft">
            {DATE_PRESETS.map((p, i) => {
              const active = state.dateRange === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setDateRange(p.key)}
                  className={`h-6 px-2 font-mono text-[10.5px] tabular-lining transition ${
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
        </FilterGroup>

        <div className="ml-auto flex items-center gap-3 font-mono text-[10.5px] tabular-lining">
          <span
            className={
              activeCount > 0 ? "text-ink" : "text-ink-faint"
            }
          >
            {activeCount === 0
              ? "No filters"
              : `${activeCount} active`}
          </span>
          <button
            type="button"
            onClick={reset}
            disabled={activeCount === 0}
            className="text-ink-muted underline decoration-rule-soft underline-offset-2 transition hover:text-ink hover:decoration-ink disabled:cursor-default disabled:text-ink-faint disabled:no-underline"
          >
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}
