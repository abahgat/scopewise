"use client";

/**
 * § Opportunities — the first substantive block of the control-center rework.
 * Vertical list of insight "cards" (really editorial rows separated by
 * hairlines), sorted by estimated tCO₂e impact descending.
 */

import { Flag } from "lucide-react";
import type { Insight, InsightCategory } from "@/lib/types";

type Props = {
  data: Insight[] | null;
};

const CATEGORY_META: Record<
  InsightCategory,
  { label: string; color: string }
> = {
  HIGH_RATIO_ROUTE: {
    label: "High-ratio route",
    color: "text-terracotta",
  },
  DEPT_BUSINESS_OVERUSE: {
    label: "Dept cabin overuse",
    color: "text-oxblood",
  },
  UNDERUSED_ECONOMY_OPPORTUNITY: {
    label: "Cabin-mix opportunity",
    color: "text-moss",
  },
  SHORT_HAUL_UPGRADE_PATTERN: {
    label: "Short-haul upgrade",
    color: "text-gold",
  },
};

const CONFIDENCE_META: Record<
  Insight["confidence"],
  { label: string; color: string }
> = {
  HIGH: { label: "High confidence", color: "text-moss" },
  MEDIUM: { label: "Medium confidence", color: "text-ink-muted" },
  LOW: { label: "Low confidence", color: "text-ink-faint" },
};

function formatImpact(tco2e: number): string {
  return tco2e.toFixed(1);
}

function SkeletonRow({ i }: { i: number }) {
  return (
    <div
      className="flex flex-col gap-3 border-t border-rule-soft py-6 first:border-t-0"
      style={{ opacity: 1 - i * 0.15 }}
    >
      <div className="h-3 w-32 animate-pulse bg-rule-soft" />
      <div className="h-6 w-3/4 animate-pulse bg-rule-soft" />
      <div className="h-3 w-full max-w-[56ch] animate-pulse bg-rule-soft/70" />
    </div>
  );
}

function InsightRow({ insight }: { insight: Insight }) {
  const cat = CATEGORY_META[insight.category];
  const conf = CONFIDENCE_META[insight.confidence];

  return (
    <article className="grid grid-cols-1 gap-4 border-t border-rule-soft py-7 first:border-t-0 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-10">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <span
            className={`font-mono text-[10px] uppercase tracking-[0.22em] ${cat.color}`}
          >
            {cat.label}
          </span>
          <span className="text-rule-soft">·</span>
          <span
            className={`font-mono text-[10px] uppercase tracking-[0.2em] ${conf.color}`}
          >
            {conf.label}
          </span>
        </div>
        <h3 className="font-display text-2xl leading-snug text-ink">
          {insight.title}
        </h3>
        <p className="max-w-[72ch] font-sans text-sm leading-relaxed text-ink-muted">
          {insight.narrative}
        </p>
      </div>

      <div className="flex flex-row items-start justify-between gap-6 lg:flex-col lg:items-end lg:justify-start lg:text-right">
        <div className="flex flex-col gap-1 lg:items-end">
          <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-ink-faint">
            Est. annualized impact
          </span>
          <span className="font-display text-[2rem] leading-none tabular-lining text-ink">
            {formatImpact(insight.impact_tco2e)}
            <span className="ml-1 font-mono text-xs uppercase tracking-wider text-ink-muted">
              tCO₂e
            </span>
          </span>
          <span className="font-display text-sm italic tabular-lining text-moss">
            {insight.impact_pct.toFixed(1)}% of current
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            // Stub — wired in a later pass
            // eslint-disable-next-line no-console
            console.log("[flag-for-review]", insight.id, insight.title);
          }}
          className="inline-flex items-center gap-1.5 border border-rule-soft bg-paper px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-muted transition hover:border-ink hover:text-ink"
        >
          <Flag className="h-3 w-3" aria-hidden="true" />
          Flag for review
        </button>
      </div>
    </article>
  );
}

export function InsightsPanel({ data }: Props) {
  if (!data) {
    return (
      <div className="flex flex-col">
        <SkeletonRow i={0} />
        <SkeletonRow i={1} />
        <SkeletonRow i={2} />
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="py-10 text-center font-display text-base italic text-ink-muted">
        No opportunities surfaced for the current filter.
      </div>
    );
  }

  const sorted = [...data].sort((a, b) => b.impact_tco2e - a.impact_tco2e);

  return (
    <div className="flex flex-col">
      {sorted.map((insight) => (
        <InsightRow key={insight.id} insight={insight} />
      ))}
    </div>
  );
}
