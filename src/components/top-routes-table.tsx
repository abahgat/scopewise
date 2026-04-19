"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, PlaneTakeoff } from "lucide-react";
import { Card, Text, Title } from "@tremor/react";
import type { TopRoute } from "@/lib/types";

type Props = {
  data: TopRoute[] | null;
};

type SortKey = "route" | "flights" | "total_kg" | "pct_of_total";
type SortDir = "asc" | "desc";

function formatKg(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}t`;
  return `${Math.round(n)} kg`;
}

function SkeletonRow({ i }: { i: number }) {
  return (
    <tr className="border-t border-zinc-100 dark:border-zinc-800" style={{ opacity: 1 - i * 0.1 }}>
      <td className="px-4 py-3">
        <div className="h-4 w-32 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
      </td>
      <td className="px-4 py-3">
        <div className="h-4 w-12 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
      </td>
      <td className="px-4 py-3">
        <div className="h-4 w-20 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
      </td>
      <td className="px-4 py-3">
        <div className="h-4 w-16 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
      </td>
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
      <th
        scope="col"
        className={`px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400 ${className ?? ""}`}
      >
        <button
          type="button"
          onClick={() => onSort(k)}
          className={`inline-flex items-center gap-1.5 transition hover:text-emerald-700 dark:hover:text-emerald-400 ${
            active ? "text-zinc-900 dark:text-zinc-50" : ""
          }`}
        >
          {label}
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </th>
    );
  };

  return (
    <Card className="ring-1 ring-zinc-200 dark:ring-zinc-800">
      <div className="flex items-start justify-between">
        <div>
          <Title>Top routes by emissions</Title>
          <Text className="mt-1 text-zinc-500 dark:text-zinc-400">
            Sorted by total kg CO₂e — click column headers to re-sort
          </Text>
        </div>
      </div>

      <div className="mt-5 -mx-4 overflow-x-auto sm:mx-0">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-zinc-50/60 dark:bg-zinc-900/60">
              <Th k="route" label="Route" />
              <Th k="flights" label="Flights" />
              <Th k="total_kg" label="Total CO₂e" />
              <Th k="pct_of_total" label="% of total" />
            </tr>
          </thead>
          <tbody>
            {!sorted
              ? Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} i={i} />)
              : sorted.length === 0
              ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-8 text-center text-sm text-zinc-500 dark:text-zinc-400"
                  >
                    No route data yet.
                  </td>
                </tr>
              )
              : sorted.map((r) => (
                  <tr
                    key={`${r.origin}-${r.destination}`}
                    className="border-t border-zinc-100 transition hover:bg-zinc-50/60 dark:border-zinc-800 dark:hover:bg-zinc-900/40"
                  >
                    <td className="px-4 py-3 text-zinc-900 dark:text-zinc-100">
                      <span className="inline-flex items-center gap-2">
                        <PlaneTakeoff className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                        <span className="font-medium tabular-nums">{r.origin}</span>
                        <span className="text-zinc-400">→</span>
                        <span className="font-medium tabular-nums">{r.destination}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-zinc-700 dark:text-zinc-300">
                      {r.flights.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 tabular-nums font-medium text-zinc-900 dark:text-zinc-100">
                      {formatKg(r.total_kg)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="w-12 tabular-nums text-right text-zinc-700 dark:text-zinc-300">
                          {r.pct_of_total.toFixed(1)}%
                        </span>
                        <div className="h-1.5 w-20 flex-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: `${Math.min(100, r.pct_of_total * 4)}%` }}
                          />
                        </div>
                      </div>
                    </td>
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
