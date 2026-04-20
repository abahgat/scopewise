"use client";

/**
 * § Opportunities — dense list of actionable insights sorted by estimated
 * tCO₂e impact descending. Tabular: category + title on the left, impact
 * numbers right-aligned. Narrative truncated to a single line by default.
 */

import { useState } from "react";
import { ChevronDown, Flag } from "lucide-react";
import type { Insight, InsightCategory } from "@/lib/types";

type Props = {
  data: Insight[] | null;
};

const CATEGORY_META: Record<
  InsightCategory,
  { label: string; dot: string }
> = {
  HIGH_RATIO_ROUTE: {
    label: "High-ratio route",
    dot: "bg-terracotta",
  },
  DEPT_BUSINESS_OVERUSE: {
    label: "Dept cabin overuse",
    dot: "bg-oxblood",
  },
  UNDERUSED_ECONOMY_OPPORTUNITY: {
    label: "Cabin-mix opportunity",
    dot: "bg-moss",
  },
  SHORT_HAUL_UPGRADE_PATTERN: {
    label: "Short-haul upgrade",
    dot: "bg-gold",
  },
};

const CONFIDENCE_LABEL: Record<Insight["confidence"], string> = {
  HIGH: "high",
  MEDIUM: "med",
  LOW: "low",
};

function SkeletonRow({ i }: { i: number }) {
  return (
    <div
      className="flex items-center gap-3 border-t border-rule-soft px-3 py-3 first:border-t-0"
      style={{ opacity: 1 - i * 0.15 }}
    >
      <div className="h-2 w-2 animate-pulse rounded-full bg-rule-soft" />
      <div className="h-3 flex-1 animate-pulse bg-rule-soft/70" />
      <div className="h-3 w-14 animate-pulse bg-rule-soft/70" />
    </div>
  );
}

function InsightRow({ insight }: { insight: Insight }) {
  const [expanded, setExpanded] = useState(false);
  const cat = CATEGORY_META[insight.category];

  return (
    <div
      className="group border-t border-rule-soft transition first:border-t-0 hover:bg-paper-soft"
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left"
      >
        <span
          className={`h-1.5 w-1.5 flex-shrink-0 rounded-full ${cat.dot}`}
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
              {cat.label}
            </span>
            <span className="text-rule-soft">·</span>
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
              {CONFIDENCE_LABEL[insight.confidence]} conf.
            </span>
          </div>
          <div className="truncate text-[13.5px] leading-snug text-ink">
            {insight.title}
          </div>
        </div>
        <div className="flex flex-col items-end gap-0.5 pl-2 text-right">
          <span className="font-mono text-[14px] font-medium tabular-lining text-ink">
            {insight.impact_tco2e.toFixed(1)}
            <span className="ml-1 text-[10px] uppercase tracking-wider text-ink-faint">
              t
            </span>
          </span>
          <span className="font-mono text-[10.5px] tabular-lining text-moss">
            {insight.impact_pct.toFixed(1)}%
          </span>
        </div>
        <ChevronDown
          aria-hidden="true"
          className={`h-3.5 w-3.5 flex-shrink-0 text-ink-faint transition-transform ${
            expanded ? "rotate-180" : ""
          }`}
        />
      </button>
      {expanded && (
        <div className="flex items-start justify-between gap-4 border-t border-rule-soft/60 bg-paper-soft/40 px-3 pb-3 pt-2">
          <p className="max-w-[68ch] text-[12.5px] leading-relaxed text-ink-muted">
            {insight.narrative}
          </p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              // eslint-disable-next-line no-console
              console.log("[flag-for-review]", insight.id, insight.title);
            }}
            className="inline-flex flex-shrink-0 items-center gap-1.5 border border-rule-soft bg-paper px-2 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted transition hover:border-ink hover:text-ink"
          >
            <Flag className="h-3 w-3" aria-hidden="true" />
            Flag
          </button>
        </div>
      )}
    </div>
  );
}

export function InsightsPanel({ data }: Props) {
  if (!data) {
    return (
      <div className="border border-rule-soft bg-paper">
        <SkeletonRow i={0} />
        <SkeletonRow i={1} />
        <SkeletonRow i={2} />
        <SkeletonRow i={3} />
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="border border-rule-soft bg-paper px-3 py-6 text-center text-[12.5px] text-ink-muted">
        No opportunities surfaced for the current filter.
      </div>
    );
  }

  const sorted = [...data].sort((a, b) => b.impact_tco2e - a.impact_tco2e);

  return (
    <div className="border border-rule-soft bg-paper">
      {sorted.map((insight) => (
        <InsightRow key={insight.id} insight={insight} />
      ))}
    </div>
  );
}
