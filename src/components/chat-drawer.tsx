"use client";

import { useChat } from "@ai-sdk/react";
import {
  Loader2,
  PenLine,
  Send,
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

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 80);
    }
  }, [open]);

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
      {/* Floating correspondence affordance — editorial button */}
      <button
        type="button"
        aria-label="Inquire"
        onClick={() => setOpen(true)}
        className="group fixed bottom-8 right-6 z-40 flex items-center gap-2.5 border border-ink bg-ink px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.2em] text-paper shadow-[3px_3px_0_var(--rule-soft)] transition hover:-translate-y-0.5 hover:shadow-[4px_4px_0_var(--rule-soft)] sm:right-10"
      >
        <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Inquire</span>
      </button>

      {/* Backdrop */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-ink/20 backdrop-blur-[2px]"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Drawer */}
      <aside
        role="dialog"
        aria-label="Ask ScopeWise"
        aria-modal="true"
        className={`fixed inset-y-0 right-0 z-50 flex w-full max-w-[440px] flex-col border-l border-rule bg-paper transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Header */}
        <header className="flex items-center justify-between border-b border-rule px-5 py-4">
          <div className="flex flex-col gap-0.5">
            <span className="font-mono text-[9px] uppercase tracking-[0.24em] text-ink-faint">
              Correspondence
            </span>
            <span className="font-display text-xl leading-none italic text-ink">
              Ask Scopewise
            </span>
          </div>
          <div className="flex items-center gap-1">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={clearChat}
                className="border border-rule-soft px-2 py-1 font-mono text-[9px] uppercase tracking-[0.2em] text-ink-muted transition hover:border-ink hover:text-ink"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              aria-label="Close chat"
              onClick={() => setOpen(false)}
              className="p-1.5 text-ink-muted transition hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Body */}
        <div
          ref={scrollRef}
          className="flex-1 space-y-5 overflow-y-auto px-5 py-5"
        >
          {!CHAT_ENABLED ? (
            <div className="space-y-4">
              <div className="border-l-2 border-terracotta bg-paper-soft px-3.5 py-3">
                <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.22em] text-terracotta">
                  Notice
                </div>
                <p className="font-display text-base italic leading-snug text-ink">
                  Correspondence is closed on the public demo.
                </p>
                <p className="mt-2 text-[12.5px] leading-relaxed text-ink-muted">
                  The Gemini agent is disabled here to keep the API key safe. The
                  walkthrough video accompanying this report shows the full agent loop:
                  tool calls, streaming prose, and a{" "}
                  <code className="border border-rule-soft bg-paper px-1 py-[1px] font-mono text-[11px] text-ink">
                    DROP TABLE
                  </code>{" "}
                  refusal.
                </p>
              </div>
              <div className="border-l border-rule-soft px-3.5 py-2 font-mono text-[10.5px] leading-relaxed text-ink-faint">
                Run locally with{" "}
                <code className="text-ink">NEXT_PUBLIC_CHAT_ENABLED=1</code> and a{" "}
                <code className="text-ink">GOOGLE_API_KEY</code> to try it.
              </div>
              <div className="opacity-60">
                <SuggestedQuestions onPick={() => {}} disabled />
              </div>
            </div>
          ) : showSuggestions ? (
            <div className="space-y-5">
              <div className="border-l-2 border-moss bg-paper-soft px-3.5 py-3">
                <p className="font-display text-base italic leading-snug text-ink">
                  Ask about emissions trends, top routes, or the business-class premium.
                </p>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-muted">
                  Every number is cited from Google TIM via Snowflake.
                </p>
              </div>
              <SuggestedQuestions onPick={onPickSuggestion} />
            </div>
          ) : (
            rendered
          )}

          {status === "submitted" && (
            <MessageBubble role="assistant">
              <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-ink-muted">
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                Composing
              </div>
            </MessageBubble>
          )}

          {error && (
            <div className="border-l-2 border-terracotta bg-paper-soft px-3.5 py-3 font-mono text-[11px] leading-relaxed text-terracotta">
              {error.message || "Something went wrong. Please try again."}
            </div>
          )}
        </div>

        {/* Input */}
        <form
          onSubmit={onSubmit}
          className="border-t border-rule px-5 py-4"
        >
          <div className="flex items-end gap-2">
            <div className="flex-1 border border-rule bg-paper px-3 py-2 transition focus-within:border-ink">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={handleInputChange}
                placeholder={
                  !CHAT_ENABLED
                    ? "Chat closed — see walkthrough"
                    : showSuggestions
                    ? SUGGESTED_QUESTIONS[0]
                    : "A follow-up inquiry…"
                }
                disabled={!CHAT_ENABLED || isStreaming}
                className="w-full bg-transparent font-display text-[15px] italic text-ink placeholder:text-ink-faint focus:outline-none disabled:opacity-60"
              />
            </div>
            <button
              type="submit"
              disabled={!CHAT_ENABLED || !input.trim() || isStreaming}
              className="flex h-[42px] w-[42px] items-center justify-center border border-ink bg-ink text-paper transition hover:bg-moss hover:border-moss disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Send"
            >
              {isStreaming ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <p className="mt-2.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-faint">
            Press <kbd className="border border-rule-soft px-1 py-[1px] font-mono text-[9px]">Esc</kbd> to close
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
    <div className={`flex flex-col gap-1.5 ${isUser ? "items-end" : "items-start"}`}>
      <span className="font-mono text-[9px] uppercase tracking-[0.22em] text-ink-faint">
        {isUser ? "— you" : "— ScopeWise"}
      </span>
      <div
        className={`max-w-[92%] space-y-1.5 text-[14px] leading-relaxed ${
          isUser
            ? "border-r-2 border-ink bg-paper-soft px-3.5 py-2.5 text-ink"
            : "border-l-2 border-moss bg-paper-soft px-3.5 py-2.5 text-ink"
        }`}
      >
        {children}
      </div>
    </div>
  );
}

function TextContent({ text }: { text: string }) {
  if (!text) return null;
  const paragraphs = text.split(/\n{2,}/);
  return (
    <div className="space-y-2 whitespace-pre-wrap break-words">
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
      className={`inline-flex items-center gap-1.5 border px-2 py-[3px] font-mono text-[10px] uppercase tracking-[0.18em] ${
        isDone
          ? "border-moss/60 bg-paper text-moss"
          : "border-terracotta/60 bg-paper text-terracotta"
      }`}
    >
      {isPending ? (
        <Loader2 className="h-2.5 w-2.5 animate-spin" aria-hidden="true" />
      ) : (
        <Wrench className="h-2.5 w-2.5" aria-hidden="true" />
      )}
      <span>
        {toolLabel(name)}
        {isPending ? "…" : ""}
      </span>
    </div>
  );
}
