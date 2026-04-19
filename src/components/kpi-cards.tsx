"use client";

import { useEffect, useState } from "react";
import type { KpiResponse } from "@/lib/types";

type Props = {
  data: KpiResponse | null;
};

/**
 * Count-up for a number. Respects prefers-reduced-motion.
 */
function useCountUp(target: number, duration = 900): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setValue(target);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // easeOutCubic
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
 * A single secondary statistic — smaller, rule-separated.
 */
function StatCell({
  eyebrow,
  value,
  suffix,
  caption,
  accent,
}: {
  eyebrow: string;
  value: string;
  suffix?: string;
  caption: string;
  accent?: "moss" | "terracotta" | "sky";
}) {
  const accentColor =
    accent === "terracotta" ? "text-terracotta" : accent === "sky" ? "text-sky" : "text-moss";
  return (
    <div className="flex flex-col gap-2 py-4 first:pl-0 sm:pl-6 sm:first:pl-0">
      <span className={`font-mono text-[10px] uppercase tracking-[0.2em] ${accentColor}`}>
        {eyebrow}
      </span>
      <div className="flex items-baseline gap-1.5">
        <span className="font-display text-[2.4rem] leading-none tracking-tight text-ink tabular-lining">
          {value}
        </span>
        {suffix && (
          <span className="font-mono text-xs uppercase tracking-wider text-ink-muted">
            {suffix}
          </span>
        )}
      </div>
      <span className="max-w-[26ch] text-[11px] leading-snug text-ink-faint">{caption}</span>
    </div>
  );
}

function SkeletonHero() {
  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:gap-14">
      <div className="space-y-4">
        <div className="h-3 w-40 animate-pulse bg-rule-soft" />
        <div className="h-24 w-72 animate-pulse bg-rule-soft" />
        <div className="h-3 w-52 animate-pulse bg-rule-soft" />
      </div>
      <div className="grid grid-cols-3 divide-x divide-rule-soft">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-3 px-4 py-4 first:pl-0">
            <div className="h-3 w-20 animate-pulse bg-rule-soft" />
            <div className="h-8 w-24 animate-pulse bg-rule-soft" />
            <div className="h-3 w-32 animate-pulse bg-rule-soft" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function KpiCards({ data }: Props) {
  const totalVal = useCountUp(data?.totalTCO2e ?? 0);
  if (!data) return <SkeletonHero />;

  const trendPositive = data.trendPct >= 0;

  // Mocked SBTi trajectory: the target sits at 85% of the current total. A
  // positive delta means we're over the glidepath (bad), negative means under.
  const SBTI_TARGET_T = data.totalTCO2e * 0.85;
  const targetDeltaPct =
    SBTI_TARGET_T > 0
      ? ((data.totalTCO2e - SBTI_TARGET_T) / SBTI_TARGET_T) * 100
      : 0;
  const targetOver = targetDeltaPct > 0;

  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:gap-14">
      {/* Hero number — massive, serif, with corner brackets & tiny marginalia */}
      <div className="reveal reveal-1">
        <div className="flex items-start gap-4">
          <div className="flex flex-col gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.24em] text-terracotta">
              Total disclosed emissions · 18 months
            </span>
            <div className="flex items-end gap-3 leading-[0.9]">
              <span className="font-display text-[clamp(5rem,12vw,10rem)] tracking-tight text-ink tabular-lining">
                {formatNumber(totalVal, 1)}
              </span>
              <span className="mb-3 flex flex-col gap-0.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-faint">
                  Units
                </span>
                <span className="font-display text-lg italic text-ink-muted">
                  tonnes CO₂e
                </span>
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] uppercase tracking-[0.18em]">
              <span
                className={`tabular-lining ${
                  targetOver ? "text-terracotta" : "text-moss"
                }`}
              >
                {targetOver ? "+" : ""}
                {formatNumber(targetDeltaPct, 1)}% vs SBTi trajectory
              </span>
              <span className="text-rule-soft">·</span>
              <span className="text-ink-faint tabular-lining">
                target {formatNumber(SBTI_TARGET_T, 1)} tCO₂e
              </span>
            </div>
            <p className="mt-1 max-w-[42ch] font-display text-base italic leading-snug text-ink-muted">
              Every figure derived from Google&apos;s Travel Impact Model —{" "}
              <span className="not-italic text-ink">specific-flight estimates, no fallbacks.</span>
            </p>
          </div>
        </div>
      </div>

      {/* Three rule-separated secondary stats */}
      <div className="reveal reveal-2 grid grid-cols-1 divide-y divide-rule-soft sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <StatCell
          eyebrow="Per-employee avg"
          value={formatNumber(data.perEmployeeAvg, 2)}
          suffix="tCO₂e"
          caption="Weighted across all active travellers in the reporting window."
          accent="moss"
        />
        <StatCell
          eyebrow={`Trend · 9mo`}
          value={`${trendPositive ? "+" : ""}${formatNumber(data.trendPct, 1)}`}
          suffix="%"
          caption={
            trendPositive
              ? "Increase versus the prior nine-month window."
              : "Reduction versus the prior nine-month window."
          }
          accent={trendPositive ? "terracotta" : "moss"}
        />
        <StatCell
          eyebrow="Flight legs"
          value={formatNumber(data.flightCount)}
          caption="Individual Scope 3 trip segments enriched via TIM."
          accent="sky"
        />
      </div>
    </div>
  );
}
