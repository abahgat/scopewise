"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, Text, Title } from "@tremor/react";
import type { TimeSeriesPoint } from "@/lib/types";

type Props = {
  data: TimeSeriesPoint[] | null;
};

const CLASS_COLORS: Record<keyof Omit<TimeSeriesPoint, "month">, { fill: string; label: string }> =
  {
    economy: { fill: "#10b981", label: "Economy" },
    premium_economy: { fill: "#f59e0b", label: "Premium econ." },
    business: { fill: "#f97316", label: "Business" },
    first: { fill: "#dc2626", label: "First" },
  };

function formatMonth(m: string): string {
  const [y, mo] = m.split("-");
  const date = new Date(Number(y), Number(mo) - 1, 1);
  return date.toLocaleDateString(undefined, { month: "short", year: "2-digit" });
}

function formatKg(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}t`;
  return `${Math.round(n)}kg`;
}

type TooltipProps = {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string; dataKey: string }>;
  label?: string;
};

function CustomTooltip({ active, payload, label }: TooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const total = payload.reduce((s, p) => s + (p.value ?? 0), 0);
  return (
    <div className="rounded-lg border border-zinc-200 bg-white/95 px-3 py-2 text-xs shadow-md dark:border-zinc-700 dark:bg-zinc-900/95">
      <div className="font-semibold text-zinc-900 dark:text-zinc-50">
        {label ? formatMonth(label) : ""}
      </div>
      <div className="mt-1 space-y-0.5">
        {payload
          .slice()
          .reverse()
          .map((p) => (
            <div key={p.dataKey} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: p.color }}
                />
                <span className="text-zinc-600 dark:text-zinc-300">
                  {CLASS_COLORS[p.dataKey as keyof typeof CLASS_COLORS]?.label ?? p.dataKey}
                </span>
              </span>
              <span className="tabular-nums font-medium text-zinc-900 dark:text-zinc-50">
                {formatKg(p.value)}
              </span>
            </div>
          ))}
      </div>
      <div className="mt-2 flex items-center justify-between gap-4 border-t border-zinc-200 pt-1 dark:border-zinc-700">
        <span className="text-zinc-500 dark:text-zinc-400">Total</span>
        <span className="tabular-nums font-semibold text-zinc-900 dark:text-zinc-50">
          {formatKg(total)}
        </span>
      </div>
    </div>
  );
}

export function EmissionsTimeline({ data }: Props) {
  if (!data) {
    return (
      <Card className="ring-1 ring-zinc-200 dark:ring-zinc-800">
        <Title>Emissions over time</Title>
        <div className="mt-6 h-80 animate-pulse rounded-md bg-zinc-100 dark:bg-zinc-900" />
      </Card>
    );
  }

  return (
    <Card className="ring-1 ring-zinc-200 dark:ring-zinc-800">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <Title>Emissions over time</Title>
          <Text className="mt-1 text-zinc-500 dark:text-zinc-400">
            Monthly kg CO₂e, stacked by cabin class
          </Text>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-zinc-600 dark:text-zinc-300">
        {(Object.entries(CLASS_COLORS) as [keyof typeof CLASS_COLORS, { fill: string; label: string }][]) .map(
          ([k, v]) => (
            <span key={k} className="flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: v.fill }}
              />
              {v.label}
            </span>
          )
        )}
      </div>

      <div className="mt-4 h-80 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 4, right: 12, bottom: 4, left: 0 }}>
            <defs>
              {(Object.entries(CLASS_COLORS) as [keyof typeof CLASS_COLORS, { fill: string }][]).map(
                ([k, v]) => (
                  <linearGradient id={`grad-${k}`} key={k} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={v.fill} stopOpacity={0.85} />
                    <stop offset="100%" stopColor={v.fill} stopOpacity={0.55} />
                  </linearGradient>
                )
              )}
            </defs>
            <CartesianGrid
              stroke="var(--chart-grid)"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              dataKey="month"
              tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={formatMonth}
            />
            <YAxis
              tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => formatKg(Number(v))}
              width={48}
            />
            <Tooltip content={<CustomTooltip />} />
            <Legend content={() => null} />
            <Area
              type="monotone"
              dataKey="economy"
              stackId="1"
              stroke={CLASS_COLORS.economy.fill}
              fill="url(#grad-economy)"
            />
            <Area
              type="monotone"
              dataKey="premium_economy"
              stackId="1"
              stroke={CLASS_COLORS.premium_economy.fill}
              fill="url(#grad-premium_economy)"
            />
            <Area
              type="monotone"
              dataKey="business"
              stackId="1"
              stroke={CLASS_COLORS.business.fill}
              fill="url(#grad-business)"
            />
            <Area
              type="monotone"
              dataKey="first"
              stackId="1"
              stroke={CLASS_COLORS.first.fill}
              fill="url(#grad-first)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
