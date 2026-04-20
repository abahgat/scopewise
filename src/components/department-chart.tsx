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

function ChartTooltip({ active, payload }: TooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0].payload;
  return (
    <div className="border border-rule-soft bg-paper px-2.5 py-1.5 text-[11px]">
      <div className="font-mono text-ink">
        {DEPT_LABELS[row.department] ?? row.department}
      </div>
      <div className="font-mono tabular-lining text-ink-muted">
        {formatKg(row.kg_per_employee)} / employee
      </div>
      <div className="font-mono tabular-lining text-ink-faint">
        {formatKg(row.total_kg)} total · {row.flight_count.toLocaleString()} legs
      </div>
    </div>
  );
}

export function DepartmentChart({ data }: Props) {
  if (!data) {
    return <div className="h-64 animate-pulse border border-rule-soft bg-rule-soft/20" />;
  }

  const sorted = [...data].sort((a, b) => b.kg_per_employee - a.kg_per_employee);
  const chartData = sorted.map((r) => ({
    ...r,
    label: DEPT_LABELS[r.department] ?? r.department,
  }));

  return (
    <div className="border border-rule-soft bg-paper px-3 py-4">
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ top: 4, right: 20, bottom: 4, left: 4 }}
          >
            <XAxis
              type="number"
              tick={{ fill: "var(--chart-axis)", fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => formatKg(Number(v))}
            />
            <YAxis
              type="category"
              dataKey="label"
              tick={{ fill: "var(--chart-label)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={88}
            />
            <Tooltip cursor={{ fill: "rgba(26, 23, 18, 0.04)" }} content={<ChartTooltip />} />
            <Bar dataKey="kg_per_employee" barSize={14}>
              {chartData.map((_, i) => (
                <Cell
                  key={i}
                  fill={i === 0 ? "var(--terracotta)" : i < 3 ? "var(--sage)" : "var(--moss)"}
                  fillOpacity={i === 0 ? 0.85 : 0.7}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
