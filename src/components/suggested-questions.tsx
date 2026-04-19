"use client";

export const SUGGESTED_QUESTIONS: string[] = [
  "Which department has the highest per-employee emissions?",
  "Top 3 routes by CO₂e",
  "What's the business-class premium on LHR–JFK?",
];

type Props = {
  onPick: (q: string) => void;
  disabled?: boolean;
};

export function SuggestedQuestions({ onPick, disabled = false }: Props) {
  return (
    <div className="space-y-3">
      <div className="font-mono text-[10px] uppercase tracking-[0.24em] text-ink-faint">
        Try asking
      </div>
      <div className="flex flex-col gap-2">
        {SUGGESTED_QUESTIONS.map((q, i) => (
          <button
            key={q}
            type="button"
            onClick={() => !disabled && onPick(q)}
            disabled={disabled}
            className="group flex items-start gap-3 border-l-2 border-rule-soft bg-paper-soft/60 px-3 py-2.5 text-left font-display text-sm italic leading-snug text-ink transition hover:border-moss hover:bg-paper-soft disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-rule-soft disabled:hover:bg-paper-soft/60"
          >
            <span className="font-mono text-[10px] leading-5 tabular-lining text-ink-faint group-hover:text-moss">
              {String(i + 1).padStart(2, "0")}
            </span>
            <span>{q}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
