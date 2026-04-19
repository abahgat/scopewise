"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { TopRoute } from "@/lib/types";

type Props = {
  data: TopRoute[] | null;
};

type SortKey = "route" | "flights" | "total_kg" | "pct_of_total" | "avg_ratio";
type SortDir = "asc" | "desc";

const RATIO_FLAG_THRESHOLD = 1.2;

function formatKg(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}t`;
  return `${Math.round(n)} kg`;
}

function SkeletonRow({ i }: { i: number }) {
  return (
    <tr className="border-t border-rule-soft" style={{ opacity: 1 - i * 0.12 }}>
      {Array.from({ length: 5 }).map((_, j) => (
        <td key={j} className="px-4 py-4">
          <div className="h-4 w-20 animate-pulse bg-rule-soft/60" />
        </td>
      ))}
    </tr>
  );
}

export function TopRoutesTable({ data }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>("total_kg");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const sorted = useMemo(() => {
    if (!data) return null;
    const arr = [...data];
    arr.sort((a, b) => {
      let v = 0;
      if (sortKey === "route") {
        v = `${a.origin}-${a.destination}`.localeCompare(`${b.origin}-${b.destination}`);
      } else if (sortKey === "avg_ratio") {
        // Null ratios sink to the bottom.
        const av = a.avg_ratio ?? -Infinity;
        const bv = b.avg_ratio ?? -Infinity;
        v = av - bv;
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

  const Th = ({ k, label, className }: { k: SortKey; label: string; className?: string }) => {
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
            Table III
          </span>
          <h3 className="font-display text-2xl leading-tight text-ink mt-1">
            Top routes, ranked by total emissions
          </h3>
          <p className="font-display text-sm italic text-ink-muted mt-0.5">
            click any column header to re-rank the ledger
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
              <Th k="total_kg" label="Total CO₂e" />
              <Th k="avg_ratio" label="vs typical" />
              <Th k="pct_of_total" label="Share" />
            </tr>
          </thead>
          <tbody>
            {!sorted
              ? Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} i={i} />)
              : sorted.length === 0
              ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 text-center font-display italic text-ink-muted"
                  >
                    No route data yet.
                  </td>
                </tr>
              )
              : sorted.map((r, i) => {
                  const ratio = r.avg_ratio ?? null;
                  const flagged =
                    ratio !== null && ratio > RATIO_FLAG_THRESHOLD;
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
                          <span className="h-px w-6 bg-ink-faint/50 group-hover:bg-terracotta" aria-hidden="true" />
                          <span className="font-mono text-sm font-medium tabular-lining text-ink">
                            {r.destination}
                          </span>
                          {flagged && (
                            <span
                              aria-label="Above baseline threshold"
                              title={`Ratio ${ratio!.toFixed(2)}× vs typical baseline`}
                              className="ml-1 font-display text-base italic leading-none text-terracotta"
                            >
                              §
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="py-3.5 align-middle font-mono text-sm tabular-lining text-ink-muted">
                        {r.flights.toLocaleString()}
                      </td>
                      <td className="py-3.5 align-middle">
                        <span className="font-display text-lg italic tabular-lining text-ink">
                          {formatKg(r.total_kg)}
                        </span>
                      </td>
                      <td className="py-3.5 align-middle">
                        {ratio === null ? (
                          <span className="font-mono text-xs tabular-lining text-ink-faint">
                            —
                          </span>
                        ) : (
                          <span
                            className={`font-display text-base italic tabular-lining ${
                              ratio > RATIO_FLAG_THRESHOLD
                                ? "text-terracotta"
                                : ratio >= 1.0
                                ? "text-ink"
                                : "text-moss"
                            }`}
                          >
                            {ratio.toFixed(2)}×
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 align-middle">
                        <div className="flex items-center gap-3">
                          <div className="h-px w-24 flex-1 max-w-[140px] bg-rule-soft">
                            <div
                              className="h-px bg-terracotta"
                              style={{ width: `${Math.min(100, r.pct_of_total * 5)}%` }}
                            />
                          </div>
                          <span className="w-12 text-right font-mono text-xs tabular-lining text-ink-muted">
                            {r.pct_of_total.toFixed(1)}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
