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
import { Card, Text, Title } from "@tremor/react";
import type { DepartmentBreakdown } from "@/lib/types";

type Props = {
  data: DepartmentBreakdown | null;
};

const DEPT_LABELS: Record<string, string> = {
  SALES: "Sales",
  ENGINEERING: "Engineering",
  EXEC: "Exec",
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

function CustomTooltip({ active, payload }: TooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0].payload;
  return (
    <div className="rounded-lg border border-zinc-200 bg-white/95 px-3 py-2 text-xs shadow-md dark:border-zinc-700 dark:bg-zinc-900/95">
      <div className="font-semibold text-zinc-900 dark:text-zinc-50">
        {DEPT_LABELS[row.department] ?? row.department}
      </div>
      <div className="mt-1 flex items-center gap-4 text-zinc-600 dark:text-zinc-300">
        <span>{formatKg(row.kg_per_employee)} / employee</span>
      </div>
      <div className="text-zinc-500 dark:text-zinc-400">
        {formatKg(row.total_kg)} total · {row.flight_count.toLocaleString()} flights
      </div>
    </div>
  );
}

export function DepartmentChart({ data }: Props) {
  if (!data) {
    return (
      <Card className="ring-1 ring-zinc-200 dark:ring-zinc-800">
        <Title>Emissions per employee by department</Title>
        <div className="mt-6 h-72 animate-pulse rounded-md bg-zinc-100 dark:bg-zinc-900" />
      </Card>
    );
  }

  const sorted = [...data].sort((a, b) => b.kg_per_employee - a.kg_per_employee);
  const chartData = sorted.map((r) => ({
    ...r,
    label: DEPT_LABELS[r.department] ?? r.department,
  }));

  return (
    <Card className="ring-1 ring-zinc-200 dark:ring-zinc-800">
      <div className="flex items-start justify-between">
        <div>
          <Title>Emissions per employee</Title>
          <Text className="mt-1 text-zinc-500 dark:text-zinc-400">
            kg CO₂e per traveler, by department
          </Text>
        </div>
      </div>
      <div className="mt-6 h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ top: 4, right: 24, bottom: 4, left: 16 }}
          >
            <XAxis
              type="number"
              tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => formatKg(Number(v))}
            />
            <YAxis
              type="category"
              dataKey="label"
              tick={{ fill: "var(--chart-label)", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={96}
            />
            <Tooltip cursor={{ fill: "rgb(161 161 170 / 0.1)" }} content={<CustomTooltip />} />
            <Bar dataKey="kg_per_employee" radius={[0, 6, 6, 0]} barSize={22}>
              {chartData.map((_, i) => (
                <Cell key={i} fill={i < 2 ? "#10b981" : "#34d399"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
