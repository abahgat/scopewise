"use client";

/**
 * § Baseline comparison — actual vs cabin-agnostic typical, per route.
 * Dense, right-aligned numerics. Ratio bar goes moss (<1.0) → gold (1.0–1.2)
 * → terracotta (>1.2).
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
      {Array.from({ length: 7 }).map((_, j) => (
        <td key={j} className="px-3 py-2.5">
          <div className="h-3 w-16 animate-pulse bg-rule-soft/60" />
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
    align = "left",
    className,
  }: {
    k: SortKey;
    label: string;
    align?: "left" | "right";
    className?: string;
  }) => {
    const active = sortKey === k;
    const Icon = active ? (sortDir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
    return (
      <th
        scope="col"
        className={`py-2 ${align === "right" ? "text-right" : "text-left"} ${
          className ?? ""
        }`}
      >
        <button
          type="button"
          onClick={() => onSort(k)}
          className={`inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.14em] transition hover:text-ink ${
            active ? "text-ink" : "text-ink-faint"
          }`}
        >
          {label}
          <Icon className="h-2.5 w-2.5" aria-hidden="true" />
        </button>
      </th>
    );
  };

  return (
    <div className="overflow-x-auto border border-rule-soft bg-paper">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-rule-soft bg-paper-soft/40">
            <th className="w-10 px-3 py-2 text-left font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
              #
            </th>
            <Th k="route" label="Route" className="px-3" />
            <Th k="flights" label="Legs" align="right" className="px-3" />
            <Th k="total_actual_kg" label="Actual" align="right" className="px-3" />
            <Th k="total_typical_kg" label="Typical" align="right" className="px-3" />
            <Th k="avg_ratio" label="Ratio" className="px-3" />
            <Th k="pct_of_total" label="Share" align="right" className="px-3" />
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
                className="px-3 py-8 text-center text-[12.5px] text-ink-muted"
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
                  className="group border-t border-rule-soft/70 transition hover:bg-paper-soft"
                >
                  <td className="px-3 py-2.5 align-middle font-mono text-[10.5px] tabular-lining text-ink-faint">
                    {String(i + 1).padStart(2, "0")}
                  </td>
                  <td className="px-3 py-2.5 align-middle">
                    <span className="inline-flex items-center gap-2">
                      <span className="font-mono text-[12.5px] tabular-lining text-ink">
                        {r.origin}
                      </span>
                      <span
                        className="h-px w-4 bg-ink-faint/50 group-hover:bg-terracotta"
                        aria-hidden="true"
                      />
                      <span className="font-mono text-[12.5px] tabular-lining text-ink">
                        {r.destination}
                      </span>
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right align-middle font-mono text-[12px] tabular-lining text-ink-muted">
                    {r.flights.toLocaleString()}
                  </td>
                  <td className="px-3 py-2.5 text-right align-middle font-mono text-[12px] tabular-lining text-ink">
                    {formatKg(r.total_actual_kg)}
                  </td>
                  <td className="px-3 py-2.5 text-right align-middle font-mono text-[12px] tabular-lining text-ink-muted">
                    {formatKg(r.total_typical_kg)}
                  </td>
                  <td className="px-3 py-2.5 align-middle">
                    <div className="flex items-center gap-2.5">
                      <div className="relative h-1 w-24 max-w-[120px] flex-1 bg-rule-soft/60">
                        <div
                          className="absolute top-[-2px] bottom-[-2px] w-px bg-ink/40"
                          style={{ left: `${(1.0 / 2.5) * 100}%` }}
                          aria-hidden="true"
                        />
                        <div
                          className={`h-1 ${color.bar}`}
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                      <span
                        className={`w-10 text-right font-mono text-[12px] tabular-lining ${color.text}`}
                      >
                        {r.avg_ratio.toFixed(2)}×
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right align-middle font-mono text-[11.5px] tabular-lining text-ink-muted">
                    {r.pct_of_total.toFixed(1)}%
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
