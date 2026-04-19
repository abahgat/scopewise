"use client";

import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DepartmentBreakdown } from "@/lib/types";

type Props = {
  data: DepartmentBreakdown | null;
};

const DEPT_LABELS: Record<string, string> = {
  SALES: "Sales",
  ENGINEERING: "Engineering",
  EXEC: "Executive",
  MARKETING: "Marketing",
  OPERATIONS: "Operations",
  FINANCE: "Finance",
};

function formatKg(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}t`;
  return `${Math.round(n)} kg`;
}

type TooltipProps = {
  active?: boolean;
  payload?: Array<{ payload: { department: string; kg_per_employee: number; total_kg: number; flight_count: number } }>;
};

function EditorialTooltip({ active, payload }: TooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0].payload;
  return (
    <div className="bg-paper border border-rule px-3 py-2 font-sans text-xs">
      <div className="font-display italic text-ink mb-1">
        {DEPT_LABELS[row.department] ?? row.department}
      </div>
      <div className="font-mono text-[11px] text-ink-muted tabular-lining">
        {formatKg(row.kg_per_employee)} / employee
      </div>
      <div className="font-mono text-[10px] text-ink-faint tabular-lining">
        {formatKg(row.total_kg)} total · {row.flight_count.toLocaleString()} legs
      </div>
    </div>
  );
}

export function DepartmentChart({ data }: Props) {
  if (!data) {
    return <div className="h-72 animate-pulse bg-rule-soft/40" />;
  }

  const sorted = [...data].sort((a, b) => b.kg_per_employee - a.kg_per_employee);
  const chartData = sorted.map((r) => ({
    ...r,
    label: DEPT_LABELS[r.department] ?? r.department,
  }));

  return (
    <div className="flex flex-col">
      <header className="flex items-baseline justify-between gap-4 pb-3">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-terracotta">
            Figure I
          </span>
          <h3 className="font-display text-2xl leading-tight text-ink mt-1">
            Emissions per employee
          </h3>
          <p className="font-display text-sm italic text-ink-muted mt-0.5">
            kilograms of CO₂ equivalent, by business unit
          </p>
        </div>
      </header>
      <div className="rule-top-soft pt-5">
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              layout="vertical"
              margin={{ top: 4, right: 28, bottom: 4, left: 4 }}
            >
              <XAxis
                type="number"
                tick={{ fill: "var(--chart-axis)", fontSize: 10.5 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => formatKg(Number(v))}
              />
              <YAxis
                type="category"
                dataKey="label"
                tick={{ fill: "var(--chart-label)", fontSize: 12, fontStyle: "italic", fontFamily: "var(--font-display)" }}
                axisLine={false}
                tickLine={false}
                width={104}
              />
              <Tooltip cursor={{ fill: "rgba(26, 23, 18, 0.04)" }} content={<EditorialTooltip />} />
              <Bar dataKey="kg_per_employee" barSize={18}>
                {chartData.map((_, i) => (
                  <Cell key={i} fill={i < 2 ? "var(--terracotta)" : i < 4 ? "var(--sage)" : "var(--moss)"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
