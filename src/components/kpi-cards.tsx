"use client";

import { useEffect, useState } from "react";
import type { KpiResponse } from "@/lib/types";

type Props = {
  data: KpiResponse | null;
};

/**
 * Count-up for a number. Respects prefers-reduced-motion.
 */
function useCountUp(target: number, duration = 700): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setValue(target);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(target * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
}

function formatNumber(n: number, digits = 0): string {
  return n.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/**
 * One tile — number first, tiny label, optional delta. Quiet surface, hairline
 * divider between cells (handled by parent grid).
 */
function Tile({
  label,
  value,
  suffix,
  delta,
  caption,
}: {
  label: string;
  value: string;
  suffix?: string;
  delta?: { pct: number; negative?: boolean; positiveIsBad?: boolean } | null;
  caption?: string;
}) {
  const deltaTone = delta
    ? (delta.positiveIsBad ? delta.pct > 0 : delta.pct < 0)
      ? "text-terracotta"
      : "text-moss"
    : "text-ink-faint";

  return (
    <div className="flex flex-col justify-between gap-3 px-5 py-4 first:pl-0 lg:border-l lg:border-rule-soft lg:first:border-l-0">
      <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
        {label}
      </span>
      <div className="flex items-baseline gap-1.5">
        <span className="font-sans text-[28px] font-medium leading-none tracking-tight text-ink tabular-lining">
          {value}
        </span>
        {suffix && (
          <span className="font-mono text-[11px] uppercase tracking-wider text-ink-faint">
            {suffix}
          </span>
        )}
      </div>
      <div className="flex items-center gap-2 font-mono text-[10.5px] tabular-lining">
        {delta ? (
          <span className={deltaTone}>
            {delta.pct > 0 ? "+" : ""}
            {formatNumber(delta.pct, 1)}%
          </span>
        ) : null}
        {caption && (
          <span className="text-ink-faint">{caption}</span>
        )}
      </div>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="grid grid-cols-2 border border-rule-soft lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className="flex flex-col gap-3 px-5 py-4 first:pl-5 lg:border-l lg:border-rule-soft lg:first:border-l-0"
        >
          <div className="h-2.5 w-24 animate-pulse bg-rule-soft/70" />
          <div className="h-7 w-20 animate-pulse bg-rule-soft/70" />
          <div className="h-2.5 w-28 animate-pulse bg-rule-soft/50" />
        </div>
      ))}
    </div>
  );
}

export function KpiCards({ data }: Props) {
  const totalVal = useCountUp(data?.totalTCO2e ?? 0);
  if (!data) return <Skeleton />;

  const trendPositive = data.trendPct >= 0;

  // Mocked SBTi trajectory: target sits at 85% of current total. A positive
  // delta means we're over the glidepath (bad), negative means under.
  const SBTI_TARGET_T = data.totalTCO2e * 0.85;
  const targetDeltaPct =
    SBTI_TARGET_T > 0
      ? ((data.totalTCO2e - SBTI_TARGET_T) / SBTI_TARGET_T) * 100
      : 0;

  return (
    <div className="grid grid-cols-2 border border-rule-soft bg-paper lg:grid-cols-4">
      <Tile
        label="Total emissions"
        value={formatNumber(totalVal, 1)}
        suffix="tCO₂e"
        delta={{ pct: targetDeltaPct, positiveIsBad: true }}
        caption="vs SBTi target"
      />
      <Tile
        label="Per employee"
        value={formatNumber(data.perEmployeeAvg, 2)}
        suffix="tCO₂e"
        caption="weighted avg"
      />
      <Tile
        label="Trend · 9mo"
        value={`${trendPositive ? "+" : ""}${formatNumber(data.trendPct, 1)}`}
        suffix="%"
        delta={{ pct: data.trendPct, positiveIsBad: true }}
        caption="vs prior window"
      />
      <Tile
        label="Flight legs"
        value={formatNumber(data.flightCount)}
        caption="enriched via TIM"
      />
    </div>
  );
}
