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

const CLASS_COLORS: Record<keyof Omit<TimeSeriesPoint, "month">, { fill: string; label: string }> =
  {
    economy: { fill: "var(--class-economy)", label: "Economy" },
    premium_economy: { fill: "var(--class-premium)", label: "Premium econ." },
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

function EditorialTooltip({ active, payload, label }: TooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const total = payload.reduce((s, p) => s + (p.value ?? 0), 0);
  return (
    <div className="bg-paper border border-rule px-3 py-2 text-xs">
      <div className="font-display italic text-ink mb-1.5">
        {label ? formatMonth(label) : ""}
      </div>
      <div className="space-y-1">
        {payload
          .slice()
          .reverse()
          .map((p) => (
            <div key={p.dataKey} className="flex items-center justify-between gap-5 font-mono text-[11px] tabular-lining">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2" style={{ backgroundColor: p.color }} />
                <span className="text-ink-muted">
                  {CLASS_COLORS[p.dataKey as keyof typeof CLASS_COLORS]?.label ?? p.dataKey}
                </span>
              </span>
              <span className="text-ink">{formatKg(p.value)}</span>
            </div>
          ))}
      </div>
      <div className="mt-2 flex items-center justify-between gap-5 border-t border-rule pt-1.5 font-mono text-[11px] tabular-lining">
        <span className="text-ink-faint uppercase tracking-wider text-[9px]">Total</span>
        <span className="font-display italic text-sm text-ink">{formatKg(total)}</span>
      </div>
    </div>
  );
}

export function EmissionsTimeline({ data }: Props) {
  if (!data) {
    return <div className="h-80 animate-pulse bg-rule-soft/40" />;
  }

  return (
    <div className="flex flex-col">
      <header className="flex items-baseline justify-between gap-4 pb-3">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-terracotta">
            Figure II
          </span>
          <h3 className="font-display text-2xl leading-tight text-ink mt-1">
            Emissions over time, stacked by cabin
          </h3>
          <p className="font-display text-sm italic text-ink-muted mt-0.5">
            monthly kg CO₂e · the business-class premium in visual form
          </p>
        </div>
        {/* Legend — editorial chip style */}
        <div className="hidden sm:flex items-center gap-3 text-[10px] font-mono uppercase tracking-[0.18em] text-ink-muted">
          {(Object.entries(CLASS_COLORS) as [keyof typeof CLASS_COLORS, { fill: string; label: string }][]) .map(
            ([k, v]) => (
              <span key={k} className="flex items-center gap-1.5">
                <span className="h-[10px] w-[10px]" style={{ backgroundColor: v.fill }} />
                {v.label}
              </span>
            )
          )}
        </div>
      </header>

      <div className="rule-top-soft pt-5">
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 4, right: 12, bottom: 4, left: 0 }}>
              <defs>
                {(Object.entries(CLASS_COLORS) as [keyof typeof CLASS_COLORS, { fill: string }][]).map(
                  ([k, v]) => (
                    <linearGradient id={`grad-${k}`} key={k} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={v.fill} stopOpacity={0.9} />
                      <stop offset="100%" stopColor={v.fill} stopOpacity={0.6} />
                    </linearGradient>
                  )
                )}
              </defs>
              <CartesianGrid
                stroke="var(--chart-grid)"
                strokeDasharray="1 3"
                vertical={false}
              />
              <XAxis
                dataKey="month"
                tick={{ fill: "var(--chart-axis)", fontSize: 10.5 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={formatMonth}
              />
              <YAxis
                tick={{ fill: "var(--chart-axis)", fontSize: 10.5 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => formatKg(Number(v))}
                width={48}
              />
              <Tooltip content={<EditorialTooltip />} />
              <Area
                type="monotone"
                dataKey="economy"
                stackId="1"
                stroke={CLASS_COLORS.economy.fill}
                strokeWidth={1.25}
                fill="url(#grad-economy)"
              />
              <Area
                type="monotone"
                dataKey="premium_economy"
                stackId="1"
                stroke={CLASS_COLORS.premium_economy.fill}
                strokeWidth={1.25}
                fill="url(#grad-premium_economy)"
              />
              <Area
                type="monotone"
                dataKey="business"
                stackId="1"
                stroke={CLASS_COLORS.business.fill}
                strokeWidth={1.25}
                fill="url(#grad-business)"
              />
              <Area
                type="monotone"
                dataKey="first"
                stackId="1"
                stroke={CLASS_COLORS.first.fill}
                strokeWidth={1.25}
                fill="url(#grad-first)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
