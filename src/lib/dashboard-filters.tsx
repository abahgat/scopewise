"use client";

/**
 * Client-side filter context for the dashboard.
 *
 * Scale note: the v2 dashboard derives KPIs / department rows / timeseries /
 * top-routes from the ~2k-row fixture (or a single live trip pull) inside the
 * client, so filter changes are instant and require no refetch. Historical
 * aggregations from the /api/dashboard/* endpoints are still fetched as a
 * starting snapshot when available, but the filter pass always operates on
 * the raw `EnrichedTrip` array.
 */

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { CabinClass, Department, EnrichedTrip } from "./types";

export type DateRangePreset = "30d" | "90d" | "12mo" | "all";

export type DashboardFilterState = {
  depts: Set<Department>;
  cabins: Set<CabinClass>;
  dateRange: DateRangePreset;
};

export type DashboardFiltersContextValue = {
  state: DashboardFilterState;
  toggleDept: (d: Department) => void;
  toggleCabin: (c: CabinClass) => void;
  setDateRange: (r: DateRangePreset) => void;
  reset: () => void;
  activeCount: number;
};

const defaultState: DashboardFilterState = {
  depts: new Set(),
  cabins: new Set(),
  dateRange: "all",
};

const DashboardFiltersContext =
  createContext<DashboardFiltersContextValue | null>(null);

export function DashboardFiltersProvider({ children }: { children: ReactNode }) {
  const [depts, setDepts] = useState<Set<Department>>(new Set());
  const [cabins, setCabins] = useState<Set<CabinClass>>(new Set());
  const [dateRange, setDateRangeState] = useState<DateRangePreset>("all");

  const toggleDept = useCallback((d: Department) => {
    setDepts((prev) => {
      const next = new Set(prev);
      if (next.has(d)) next.delete(d);
      else next.add(d);
      return next;
    });
  }, []);

  const toggleCabin = useCallback((c: CabinClass) => {
    setCabins((prev) => {
      const next = new Set(prev);
      if (next.has(c)) next.delete(c);
      else next.add(c);
      return next;
    });
  }, []);

  const setDateRange = useCallback((r: DateRangePreset) => {
    setDateRangeState(r);
  }, []);

  const reset = useCallback(() => {
    setDepts(new Set());
    setCabins(new Set());
    setDateRangeState("all");
  }, []);

  const activeCount = depts.size + cabins.size + (dateRange !== "all" ? 1 : 0);

  const value = useMemo<DashboardFiltersContextValue>(
    () => ({
      state: { depts, cabins, dateRange },
      toggleDept,
      toggleCabin,
      setDateRange,
      reset,
      activeCount,
    }),
    [depts, cabins, dateRange, toggleDept, toggleCabin, setDateRange, reset, activeCount]
  );

  return (
    <DashboardFiltersContext.Provider value={value}>
      {children}
    </DashboardFiltersContext.Provider>
  );
}

export function useDashboardFilters(): DashboardFiltersContextValue {
  const ctx = useContext(DashboardFiltersContext);
  if (!ctx) {
    throw new Error(
      "useDashboardFilters must be used inside <DashboardFiltersProvider>"
    );
  }
  return ctx;
}

function dateCutoff(range: DateRangePreset, now = new Date()): Date | null {
  if (range === "all") return null;
  const cutoff = new Date(now);
  if (range === "30d") cutoff.setDate(cutoff.getDate() - 30);
  else if (range === "90d") cutoff.setDate(cutoff.getDate() - 90);
  else if (range === "12mo") cutoff.setMonth(cutoff.getMonth() - 12);
  return cutoff;
}

/**
 * Pure utility — filters an `EnrichedTrip` array by the active filter state.
 * A filter dimension with an empty set is treated as "no restriction".
 * Date-range uses `now` defaulting to the real current date, but callers can
 * override for deterministic snapshots (fixture spans Oct 2024 – Mar 2026).
 */
export function applyFilters(
  trips: EnrichedTrip[],
  state: DashboardFilterState,
  now?: Date
): EnrichedTrip[] {
  const cutoff = dateCutoff(state.dateRange, now);
  return trips.filter((t) => {
    if (state.depts.size > 0 && !state.depts.has(t.department)) return false;
    if (state.cabins.size > 0 && !state.cabins.has(t.class_of_service))
      return false;
    if (cutoff) {
      const d = new Date(t.departure_date);
      if (d < cutoff) return false;
    }
    return true;
  });
}
