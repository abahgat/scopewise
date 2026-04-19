"use client";

import { useChat } from "@ai-sdk/react";
import {
  Bot,
  Loader2,
  MessageSquare,
  Send,
  Sparkles,
  User2,
  Wrench,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { SUGGESTED_QUESTIONS, SuggestedQuestions } from "./suggested-questions";

const TOOL_LABELS: Record<string, string> = {
  run_sql: "Querying Snowflake",
  get_top_routes: "Fetching top routes",
  get_department_breakdown: "Fetching department breakdown",
  compare_to_benchmark: "Comparing against benchmark",
  explain_chart: "Explaining chart",
};

function toolLabel(name: string): string {
  return TOOL_LABELS[name] ?? name;
}

const CHAT_ENABLED = process.env.NEXT_PUBLIC_CHAT_ENABLED === "1";

export function ChatDrawer() {
  const [open, setOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const {
    messages,
    input,
    handleInputChange,
    handleSubmit,
    append,
    status,
    error,
    setMessages,
  } = useChat({
    api: "/api/chat",
    maxSteps: 5,
  });

  const isStreaming = status === "streaming" || status === "submitted";

  // Close on escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Focus the input when opening
  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 80);
    }
  }, [open]);

  // Autoscroll to bottom as messages stream
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, isStreaming]);

  const onPickSuggestion = useCallback(
    (q: string) => {
      append({ role: "user", content: q });
    },
    [append]
  );

  const clearChat = useCallback(() => {
    setMessages([]);
  }, [setMessages]);

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!input.trim() || isStreaming) return;
    handleSubmit(e);
  };

  const showSuggestions = messages.length === 0;

  const rendered = useMemo(() => {
    return messages.map((m) => {
      // Prefer parts if available, else fall back to content + toolInvocations
      const parts = m.parts ?? [];
      const hasParts = parts.length > 0;
      return (
        <MessageBubble key={m.id} role={m.role as "user" | "assistant" | "data" | "system"}>
          {hasParts
            ? parts.map((p, i) => {
                if (p.type === "text") {
                  return <TextContent key={i} text={p.text} />;
                }
                if (p.type === "tool-invocation") {
                  return (
                    <ToolChip
                      key={i}
                      name={p.toolInvocation.toolName}
                      state={p.toolInvocation.state}
                    />
                  );
                }
                return null;
              })
            : (
              <>
                {m.toolInvocations?.map((t, i) => (
                  <ToolChip key={i} name={t.toolName} state={t.state} />
                ))}
                {m.content && <TextContent text={m.content} />}
              </>
            )}
        </MessageBubble>
      );
    });
  }, [messages]);

  return (
    <>
      {/* Floating action button */}
      <button
        type="button"
        aria-label="Ask ScopeWise"
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-40 inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-600/30 transition hover:-translate-y-0.5 hover:bg-emerald-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-50 dark:focus-visible:ring-offset-zinc-950"
      >
        <MessageSquare className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">Ask ScopeWise</span>
        <span className="inline sm:hidden">Ask</span>
      </button>

      {/* Backdrop (mobile) */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-zinc-950/30 backdrop-blur-sm sm:bg-transparent sm:backdrop-blur-0"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Drawer */}
      <aside
        role="dialog"
        aria-label="Ask ScopeWise chat"
        aria-modal="true"
        className={`fixed inset-y-0 right-0 z-50 flex w-full max-w-[420px] flex-col border-l border-zinc-200 bg-white shadow-2xl transition-transform duration-300 ease-out dark:border-zinc-800 dark:bg-zinc-950 ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Header */}
        <header className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="flex flex-col leading-tight">
              <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                Ask ScopeWise
              </span>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Grounded in Snowflake · Gemini 2.0 Flash
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={clearChat}
                className="rounded-md px-2 py-1 text-xs text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              aria-label="Close chat"
              onClick={() => setOpen(false)}
              className="rounded-md p-1.5 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Messages */}
        <div
          ref={scrollRef}
          className="flex-1 space-y-4 overflow-y-auto px-4 py-4"
        >
          {!CHAT_ENABLED ? (
            <div className="space-y-3">
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                <div className="mb-1.5 font-semibold">Chat disabled in public demo</div>
                <p className="leading-relaxed">
                  To keep the Gemini API key safe from abuse, the live chat agent is
                  switched off here. The walkthrough video in the writeup shows the
                  full agent loop — tool calls, streaming answers, and the{" "}
                  <code className="rounded bg-amber-100 px-1 py-0.5 text-[11px] dark:bg-amber-900/50">
                    DROP TABLE
                  </code>{" "}
                  refusal.
                </p>
              </div>
              <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                Run locally with{" "}
                <code className="rounded bg-zinc-200 px-1 py-0.5 font-mono text-[11px] dark:bg-zinc-800">
                  NEXT_PUBLIC_CHAT_ENABLED=1
                </code>{" "}
                and a{" "}
                <code className="rounded bg-zinc-200 px-1 py-0.5 font-mono text-[11px] dark:bg-zinc-800">
                  GOOGLE_API_KEY
                </code>{" "}
                to try it.
              </div>
              <div className="opacity-60">
                <SuggestedQuestions onPick={() => {}} disabled />
              </div>
            </div>
          ) : showSuggestions ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                Ask about emissions trends, top routes, or cabin-class premiums. Every number is
                cited from Google TIM via Snowflake.
              </div>
              <SuggestedQuestions onPick={onPickSuggestion} />
            </div>
          ) : (
            rendered
          )}

          {status === "submitted" && (
            <MessageBubble role="assistant">
              <div className="inline-flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Thinking…
              </div>
            </MessageBubble>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
              {error.message || "Something went wrong. Please try again."}
            </div>
          )}
        </div>

        {/* Input */}
        <form
          onSubmit={onSubmit}
          className="border-t border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950"
        >
          <div className="flex items-end gap-2">
            <div className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 transition focus-within:border-emerald-400 focus-within:bg-white dark:border-zinc-800 dark:bg-zinc-900 dark:focus-within:border-emerald-700 dark:focus-within:bg-zinc-900">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={handleInputChange}
                placeholder={
                  !CHAT_ENABLED
                    ? "Chat disabled — see walkthrough video"
                    : showSuggestions
                    ? SUGGESTED_QUESTIONS[0]
                    : "Ask a follow-up…"
                }
                disabled={!CHAT_ENABLED || isStreaming}
                className="w-full bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none disabled:opacity-60 dark:text-zinc-50 dark:placeholder:text-zinc-500"
              />
            </div>
            <button
              type="submit"
              disabled={!CHAT_ENABLED || !input.trim() || isStreaming}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm transition hover:bg-emerald-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-offset-zinc-950"
              aria-label="Send message"
            >
              {isStreaming ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <p className="mt-2 text-[11px] text-zinc-400 dark:text-zinc-500">
            Press <kbd className="rounded bg-zinc-100 px-1 py-0.5 font-mono text-[10px] dark:bg-zinc-800">Esc</kbd> to close
          </p>
        </form>
      </aside>
    </>
  );
}

function MessageBubble({
  role,
  children,
}: {
  role: "user" | "assistant" | "system" | "data";
  children: React.ReactNode;
}) {
  const isUser = role === "user";
  return (
    <div className={`flex items-start gap-2 ${isUser ? "flex-row-reverse" : ""}`}>
      <div
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
          isUser
            ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
            : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
        }`}
        aria-hidden="true"
      >
        {isUser ? <User2 className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
      </div>
      <div
        className={`max-w-[86%] space-y-1.5 rounded-2xl px-3.5 py-2.5 text-sm ${
          isUser
            ? "rounded-tr-sm bg-emerald-600 text-white"
            : "rounded-tl-sm bg-zinc-100 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
        }`}
      >
        {children}
      </div>
    </div>
  );
}

function TextContent({ text }: { text: string }) {
  if (!text) return null;
  // Loose markdown-ish rendering: split into paragraphs, preserve line breaks
  const paragraphs = text.split(/\n{2,}/);
  return (
    <div className="space-y-2 whitespace-pre-wrap break-words leading-relaxed">
      {paragraphs.map((p, i) => (
        <p key={i}>{p}</p>
      ))}
    </div>
  );
}

function ToolChip({
  name,
  state,
}: {
  name: string;
  state: "partial-call" | "call" | "result";
}) {
  const isDone = state === "result";
  const isPending = state !== "result";
  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
        isDone
          ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
          : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
      }`}
    >
      {isPending ? (
        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
      ) : (
        <Wrench className="h-3 w-3" aria-hidden="true" />
      )}
      <span>
        {toolLabel(name)}
        {isPending ? "…" : ""}
      </span>
    </div>
  );
}
