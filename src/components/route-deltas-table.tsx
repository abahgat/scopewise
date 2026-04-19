"use client";

/**
 * § Baseline comparison — actual vs cabin-agnostic typical, per route.
 * Bars on the ratio column go moss (<1.0) → gold (1.0–1.2) → terracotta (>1.2).
 */

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { RouteDelta } from "@/lib/types";

type Props = {
  data: RouteDelta[] | null;
};

type SortKey =
  | "route"
  | "flights"
  | "total_actual_kg"
  | "total_typical_kg"
  | "avg_ratio"
  | "pct_of_total";
type SortDir = "asc" | "desc";

function formatKg(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}t`;
  return `${Math.round(n)} kg`;
}

function ratioColor(ratio: number): { bar: string; text: string } {
  if (ratio < 1.0) {
    return { bar: "bg-moss", text: "text-moss" };
  }
  if (ratio <= 1.2) {
    return { bar: "bg-gold", text: "text-ink" };
  }
  return { bar: "bg-terracotta", text: "text-terracotta" };
}

function SkeletonRow({ i }: { i: number }) {
  return (
    <tr className="border-t border-rule-soft" style={{ opacity: 1 - i * 0.14 }}>
      {Array.from({ length: 6 }).map((_, j) => (
        <td key={j} className="px-4 py-4">
          <div className="h-4 w-20 animate-pulse bg-rule-soft/60" />
        </td>
      ))}
    </tr>
  );
}

export function RouteDeltasTable({ data }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>("avg_ratio");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const sorted = useMemo(() => {
    if (!data) return null;
    const arr = [...data];
    arr.sort((a, b) => {
      let v = 0;
      if (sortKey === "route") {
        v = `${a.origin}-${a.destination}`.localeCompare(
          `${b.origin}-${b.destination}`
        );
      } else {
        v = (a[sortKey] as number) - (b[sortKey] as number);
      }
      return sortDir === "asc" ? v : -v;
    });
    return arr;
  }, [data, sortKey, sortDir]);

  const onSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      setSortDir(key === "route" ? "asc" : "desc");
    }
  };

  const Th = ({
    k,
    label,
    className,
  }: {
    k: SortKey;
    label: string;
    className?: string;
  }) => {
    const active = sortKey === k;
    const Icon = active ? (sortDir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
    return (
      <th scope="col" className={`py-3 text-left ${className ?? ""}`}>
        <button
          type="button"
          onClick={() => onSort(k)}
          className={`inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] transition hover:text-ink ${
            active ? "text-ink" : "text-ink-faint"
          }`}
        >
          {label}
          <Icon className="h-3 w-3" aria-hidden="true" />
        </button>
      </th>
    );
  };

  return (
    <div className="flex flex-col">
      <header className="flex items-baseline justify-between gap-4 pb-3">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-terracotta">
            Table II
          </span>
          <h3 className="mt-1 font-display text-2xl leading-tight text-ink">
            Actual vs typical, by route
          </h3>
          <p className="mt-0.5 font-display text-sm italic text-ink-muted">
            how far each route runs from Google TIM&apos;s cabin-agnostic baseline
          </p>
        </div>
      </header>

      <div className="rule-top-soft -mx-4 overflow-x-auto sm:mx-0">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-rule">
              <th className="w-8 py-3 text-left font-mono text-[10px] uppercase tracking-[0.2em] text-ink-faint">
                №
              </th>
              <Th k="route" label="Route" className="pl-1" />
              <Th k="flights" label="Legs" />
              <Th k="total_actual_kg" label="Actual" />
              <Th k="total_typical_kg" label="Typical" />
              <Th k="avg_ratio" label="Ratio" />
              <Th k="pct_of_total" label="Share" />
            </tr>
          </thead>
          <tbody>
            {!sorted ? (
              Array.from({ length: 6 }).map((_, i) => (
                <SkeletonRow key={i} i={i} />
              ))
            ) : sorted.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="py-10 text-center font-display italic text-ink-muted"
                >
                  No route-level baseline data for this filter.
                </td>
              </tr>
            ) : (
              sorted.map((r, i) => {
                const color = ratioColor(r.avg_ratio);
                const widthPct = Math.min(100, (r.avg_ratio / 2.5) * 100);
                return (
                  <tr
                    key={`${r.origin}-${r.destination}`}
                    className="group border-b border-rule-soft transition hover:bg-paper-soft"
                  >
                    <td className="py-3.5 align-middle font-mono text-[11px] tabular-lining text-ink-faint">
                      {String(i + 1).padStart(2, "0")}
                    </td>
                    <td className="py-3.5 pl-1 align-middle">
                      <span className="inline-flex items-center gap-2.5">
                        <span className="font-mono text-sm font-medium tabular-lining text-ink">
                          {r.origin}
                        </span>
                        <span
                          className="h-px w-6 bg-ink-faint/50 group-hover:bg-terracotta"
                          aria-hidden="true"
                        />
                        <span className="font-mono text-sm font-medium tabular-lining text-ink">
                          {r.destination}
                        </span>
                      </span>
                    </td>
                    <td className="py-3.5 align-middle font-mono text-sm tabular-lining text-ink-muted">
                      {r.flights.toLocaleString()}
                    </td>
                    <td className="py-3.5 align-middle font-mono text-sm tabular-lining text-ink">
                      {formatKg(r.total_actual_kg)}
                    </td>
                    <td className="py-3.5 align-middle font-mono text-sm tabular-lining text-ink-muted">
                      {formatKg(r.total_typical_kg)}
                    </td>
                    <td className="py-3.5 align-middle">
                      <div className="flex items-center gap-3">
                        <div className="relative h-1.5 w-32 max-w-[140px] flex-1 bg-rule-soft/60">
                          {/* 1.0 baseline tick */}
                          <div
                            className="absolute top-[-2px] bottom-[-2px] w-px bg-ink/50"
                            style={{ left: `${(1.0 / 2.5) * 100}%` }}
                            aria-hidden="true"
                          />
                          <div
                            className={`h-1.5 ${color.bar}`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                        <span
                          className={`w-10 text-right font-display text-base italic tabular-lining ${color.text}`}
                        >
                          {r.avg_ratio.toFixed(2)}×
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 align-middle font-mono text-xs tabular-lining text-ink-muted">
                      {r.pct_of_total.toFixed(1)}%
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <p className="mt-4 max-w-[72ch] font-display text-sm italic leading-snug text-ink-muted">
        Typical baseline from Google TIM&apos;s{" "}
        <span className="not-italic font-mono text-[11px] text-ink">
          computeTypicalFlightEmissions
        </span>{" "}
        — cabin-agnostic, so a BUSINESS-heavy route will show a high ratio by
        design.
      </p>
    </div>
  );
}
