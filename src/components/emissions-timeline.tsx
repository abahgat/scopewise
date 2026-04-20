"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TimeSeriesPoint } from "@/lib/types";

type Props = {
  data: TimeSeriesPoint[] | null;
};

const CLASS_COLORS: Record<
  keyof Omit<TimeSeriesPoint, "month">,
  { fill: string; label: string }
> = {
  economy: { fill: "var(--class-economy)", label: "Economy" },
  premium_economy: { fill: "var(--class-premium)", label: "Premium" },
  business: { fill: "var(--class-business)", label: "Business" },
  first: { fill: "var(--class-first)", label: "First" },
};

function formatMonth(m: string): string {
  const [y, mo] = m.split("-");
  const date = new Date(Number(y), Number(mo) - 1, 1);
  return date.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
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

function ChartTooltip({ active, payload, label }: TooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const total = payload.reduce((s, p) => s + (p.value ?? 0), 0);
  return (
    <div className="border border-rule-soft bg-paper px-2.5 py-1.5 text-[11px]">
      <div className="mb-1 font-mono text-ink">
        {label ? formatMonth(label) : ""}
      </div>
      <div className="space-y-0.5">
        {payload
          .slice()
          .reverse()
          .map((p) => (
            <div
              key={p.dataKey}
              className="flex items-center justify-between gap-4 font-mono tabular-lining"
            >
              <span className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5" style={{ backgroundColor: p.color }} />
                <span className="text-ink-muted">
                  {CLASS_COLORS[p.dataKey as keyof typeof CLASS_COLORS]?.label ??
                    p.dataKey}
                </span>
              </span>
              <span className="text-ink">{formatKg(p.value)}</span>
            </div>
          ))}
      </div>
      <div className="mt-1 flex items-center justify-between gap-4 border-t border-rule-soft pt-1 font-mono tabular-lining">
        <span className="text-ink-faint">Total</span>
        <span className="font-medium text-ink">{formatKg(total)}</span>
      </div>
    </div>
  );
}

export function EmissionsTimeline({ data }: Props) {
  if (!data) {
    return <div className="h-64 animate-pulse border border-rule-soft bg-rule-soft/20" />;
  }

  return (
    <div className="border border-rule-soft bg-paper px-3 py-4">
      <div className="mb-2 flex items-center justify-end gap-3 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
        {(
          Object.entries(CLASS_COLORS) as [
            keyof typeof CLASS_COLORS,
            { fill: string; label: string }
          ][]
        ).map(([k, v]) => (
          <span key={k} className="flex items-center gap-1">
            <span className="h-2 w-2" style={{ backgroundColor: v.fill }} />
            {v.label}
          </span>
        ))}
      </div>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 4, right: 8, bottom: 4, left: 0 }}>
            <CartesianGrid
              stroke="var(--chart-grid)"
              strokeDasharray="1 3"
              vertical={false}
            />
            <XAxis
              dataKey="month"
              tick={{ fill: "var(--chart-axis)", fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={formatMonth}
            />
            <YAxis
              tick={{ fill: "var(--chart-axis)", fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => formatKg(Number(v))}
              width={44}
            />
            <Tooltip content={<ChartTooltip />} />
            <Area
              type="monotone"
              dataKey="economy"
              stackId="1"
              stroke={CLASS_COLORS.economy.fill}
              strokeWidth={1}
              fill={CLASS_COLORS.economy.fill}
              fillOpacity={0.55}
            />
            <Area
              type="monotone"
              dataKey="premium_economy"
              stackId="1"
              stroke={CLASS_COLORS.premium_economy.fill}
              strokeWidth={1}
              fill={CLASS_COLORS.premium_economy.fill}
              fillOpacity={0.55}
            />
            <Area
              type="monotone"
              dataKey="business"
              stackId="1"
              stroke={CLASS_COLORS.business.fill}
              strokeWidth={1}
              fill={CLASS_COLORS.business.fill}
              fillOpacity={0.55}
            />
            <Area
              type="monotone"
              dataKey="first"
              stackId="1"
              stroke={CLASS_COLORS.first.fill}
              strokeWidth={1}
              fill={CLASS_COLORS.first.fill}
              fillOpacity={0.55}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
