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
      {Array.from({ length: 6 }).map((_, j) => (
        <td key={j} className="px-3 py-2.5">
          <div className="h-3 w-16 animate-pulse bg-rule-soft/60" />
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
            <Th k="total_kg" label="Total CO₂e" align="right" className="px-3" />
            <Th k="avg_ratio" label="vs typical" align="right" className="px-3" />
            <Th k="pct_of_total" label="Share" className="px-3" />
          </tr>
        </thead>
        <tbody>
          {!sorted ? (
            Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} i={i} />)
          ) : sorted.length === 0 ? (
            <tr>
              <td
                colSpan={6}
                className="px-3 py-8 text-center text-[12.5px] text-ink-muted"
              >
                No route data yet.
              </td>
            </tr>
          ) : (
            sorted.map((r, i) => {
              const ratio = r.avg_ratio ?? null;
              const flagged = ratio !== null && ratio > RATIO_FLAG_THRESHOLD;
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
                      {flagged && (
                        <span
                          aria-label="Above baseline threshold"
                          title={`Ratio ${ratio!.toFixed(2)}× vs typical baseline`}
                          className="ml-1 font-mono text-[11px] font-medium leading-none text-terracotta"
                        >
                          !
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right align-middle font-mono text-[12px] tabular-lining text-ink-muted">
                    {r.flights.toLocaleString()}
                  </td>
                  <td className="px-3 py-2.5 text-right align-middle font-mono text-[12.5px] font-medium tabular-lining text-ink">
                    {formatKg(r.total_kg)}
                  </td>
                  <td className="px-3 py-2.5 text-right align-middle">
                    {ratio === null ? (
                      <span className="font-mono text-[11.5px] tabular-lining text-ink-faint">
                        —
                      </span>
                    ) : (
                      <span
                        className={`font-mono text-[12px] tabular-lining ${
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
                  <td className="px-3 py-2.5 align-middle">
                    <div className="flex items-center gap-2.5">
                      <div className="h-1 w-24 max-w-[120px] flex-1 bg-rule-soft/60">
                        <div
                          className="h-1 bg-terracotta/70"
                          style={{ width: `${Math.min(100, r.pct_of_total * 5)}%` }}
                        />
                      </div>
                      <span className="w-10 text-right font-mono text-[11.5px] tabular-lining text-ink-muted">
                        {r.pct_of_total.toFixed(1)}%
                      </span>
                    </div>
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
