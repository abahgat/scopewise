import { ExternalLink } from "lucide-react";

/**
 * Masthead — editorial/report framing. Fixed at top with a double-rule below.
 * Issue code on the right reinforces the "periodical" conceit.
 */
export function SiteHeader() {
  const issueDate = new Date("2026-04-19").toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  return (
    <header className="sticky top-0 z-30 bg-paper/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1280px] items-end justify-between gap-6 px-6 pb-3 pt-5 sm:px-10 lg:px-14">
        {/* Wordmark */}
        <div className="flex items-baseline gap-3">
          <span className="font-display text-[1.8rem] leading-none tracking-tight text-ink">
            Scopewise
          </span>
          <span className="hidden font-mono text-[10px] uppercase tracking-[0.22em] text-ink-faint sm:inline">
            · The Scope 3 Report
          </span>
        </div>

        {/* Issue metadata */}
        <div className="flex items-center gap-4 font-mono text-[10px] uppercase tracking-[0.22em] text-ink-faint">
          <span className="hidden md:inline">
            Vol. 01 · No. 04
          </span>
          <span className="hidden md:inline text-ink-faint/50">/</span>
          <span className="hidden sm:inline tabular-lining">{issueDate}</span>
          <a
            href="https://developers.google.com/travel/impact-model"
            target="_blank"
            rel="noreferrer"
            className="group inline-flex items-center gap-1.5 border border-rule/50 bg-paper px-2.5 py-1 text-[9px] uppercase tracking-[0.18em] text-ink transition hover:border-moss hover:text-moss"
          >
            <span className="h-1 w-1 rounded-full bg-moss group-hover:animate-pulse" />
            Google TIM
            <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
          </a>
        </div>
      </div>
      <div className="mx-auto h-px max-w-[1280px] bg-rule" />
      <div className="mx-auto mt-[2px] h-px max-w-[1280px] bg-rule" />
    </header>
  );
}
