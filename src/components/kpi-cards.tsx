"use client";

import { Card, Metric, Text, Badge } from "@tremor/react";
import { ArrowDownRight, ArrowUpRight, Plane, Users, Globe2, TrendingUp } from "lucide-react";
import type { KpiResponse } from "@/lib/types";

type Props = {
  data: KpiResponse | null;
};

function formatNumber(n: number, digits = 0): string {
  return n.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function SkeletonCard() {
  return (
    <Card className="ring-1 ring-zinc-200 dark:ring-zinc-800">
      <div className="flex items-center justify-between">
        <div className="h-4 w-24 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
        <div className="h-5 w-5 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
      </div>
      <div className="mt-3 h-8 w-32 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
      <div className="mt-2 h-3 w-40 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
    </Card>
  );
}

export function KpiCards({ data }: Props) {
  if (!data) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  const trendPositive = data.trendPct >= 0;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Card className="ring-1 ring-zinc-200 dark:ring-zinc-800">
        <div className="flex items-center justify-between">
          <Text className="text-zinc-500 dark:text-zinc-400">Total emissions (18mo)</Text>
          <Globe2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
        </div>
        <Metric className="mt-2">
          {formatNumber(data.totalTCO2e, 1)}
          <span className="ml-1 text-base font-medium text-zinc-500 dark:text-zinc-400">
            tCO₂e
          </span>
        </Metric>
        <Text className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          All rows sourced from Google TIM
        </Text>
      </Card>

      <Card className="ring-1 ring-zinc-200 dark:ring-zinc-800">
        <div className="flex items-center justify-between">
          <Text className="text-zinc-500 dark:text-zinc-400">Per-employee avg</Text>
          <Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
        </div>
        <Metric className="mt-2">
          {formatNumber(data.perEmployeeAvg, 2)}
          <span className="ml-1 text-base font-medium text-zinc-500 dark:text-zinc-400">
            tCO₂e
          </span>
        </Metric>
        <Text className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          Across all active travelers
        </Text>
      </Card>

      <Card className="ring-1 ring-zinc-200 dark:ring-zinc-800">
        <div className="flex items-center justify-between">
          <Text className="text-zinc-500 dark:text-zinc-400">Trend vs prior period</Text>
          <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <Metric>
            {trendPositive ? "+" : ""}
            {data.trendPct.toFixed(1)}%
          </Metric>
          <Badge
            color={trendPositive ? "red" : "emerald"}
            icon={trendPositive ? ArrowUpRight : ArrowDownRight}
          >
            {trendPositive ? "Up" : "Down"}
          </Badge>
        </div>
        <Text className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          Last 9mo vs prior 9mo
        </Text>
      </Card>

      <Card className="ring-1 ring-zinc-200 dark:ring-zinc-800">
        <div className="flex items-center justify-between">
          <Text className="text-zinc-500 dark:text-zinc-400">Flights booked</Text>
          <Plane className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
        </div>
        <Metric className="mt-2">{formatNumber(data.flightCount)}</Metric>
        <Text className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          Individual trip legs, 18 months
        </Text>
      </Card>
    </div>
  );
}
