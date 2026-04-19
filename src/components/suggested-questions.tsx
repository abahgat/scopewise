"use client";

import { Sparkles } from "lucide-react";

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
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
        Try asking
      </div>
      <div className="flex flex-col gap-2">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => !disabled && onPick(q)}
            disabled={disabled}
            className="group flex items-center justify-between rounded-lg border border-zinc-200 bg-white px-3 py-2 text-left text-sm text-zinc-700 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-zinc-200 disabled:hover:bg-white disabled:hover:text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-300 dark:disabled:hover:border-zinc-800 dark:disabled:hover:bg-zinc-900 dark:disabled:hover:text-zinc-300"
          >
            <span>{q}</span>
            <span className="text-xs text-zinc-400 opacity-0 transition group-hover:opacity-100">
              ↵
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
