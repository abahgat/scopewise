import { ExternalLink } from "lucide-react";

/**
 * Dashboard chrome — thin top bar with wordmark and dataset source badge.
 * Hairline rule below instead of a heavy double-rule to keep the feel calm.
 */
export function SiteHeader() {
  const issueDate = new Date("2026-04-19").toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  return (
    <header className="sticky top-0 z-30 border-b border-rule-soft bg-paper/95 backdrop-blur-sm">
      <div className="mx-auto flex h-12 max-w-[1320px] items-center justify-between gap-6 px-5 sm:px-8 lg:px-12">
        <div className="flex items-baseline gap-3">
          <span className="font-sans text-[15px] font-semibold tracking-tight text-ink">
            Scopewise
          </span>
          <span className="hidden font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint sm:inline">
            Scope 3 · Cat. 6
          </span>
        </div>

        <div className="flex items-center gap-4 font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
          <span className="hidden sm:inline tabular-lining">{issueDate}</span>
          <a
            href="https://developers.google.com/travel/impact-model"
            target="_blank"
            rel="noreferrer"
            className="group inline-flex items-center gap-1.5 border border-rule-soft bg-paper px-2 py-1 text-[10px] uppercase tracking-[0.14em] text-ink-muted transition hover:border-ink hover:text-ink"
          >
            <span className="h-1 w-1 rounded-full bg-moss" />
            Google TIM
            <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    </header>
  );
}
