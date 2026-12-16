"use client";

import { useState } from "react";

const INPUT =
  "mt-1 w-full min-h-[44px] rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-base";
const PRIMARY =
  "min-h-[44px] shrink-0 rounded-lg bg-[var(--navy)] px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50 dark:bg-white dark:text-[var(--navy)]";

type Answer = {
  answer: string;
  searchedWeb: boolean;
  searches: string[];
  basedOn: string[];
  /** Today's search allowance is used up, so the answer came from records only. */
  searchBudgetSpent?: boolean;
};

/**
 * Ask a question about your own records, or about something outside them.
 *
 * The assistant decides for itself whether a question needs the internet, so
 * "what did I spend on food" costs nothing extra and "calories in basmati rice"
 * actually gets answered. The reply says which source it used, so a web result
 * is never mistaken for a figure from the owner's own history.
 */
export function AiAsk() {
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<Answer | null>(null);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask() {
    const q = question.trim();
    if (!q) return;
    setAsking(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/ai/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const body = (await res.json()) as Answer & { error?: string };
      if (!res.ok || !body.answer) {
        setError(body.error ?? "The assistant could not answer that. Try rephrasing.");
        return;
      }
      setResult(body);
    } catch {
      setError("Could not reach the assistant. Check your connection.");
    } finally {
      setAsking(false);
    }
  }

  return (
    <div className="mt-3 space-y-3">
      <label htmlFor="ai_question" className="block text-xs muted">
        Ask anything
        <input
          id="ai_question"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void ask();
            }
          }}
          maxLength={400}
          placeholder="What's my average weight this month?"
          className={INPUT}
        />
      </label>

      <button type="button" onClick={ask} disabled={asking || !question.trim()} className={PRIMARY}>
        {asking ? "Looking…" : "Ask"}
      </button>

      {error ? (
        <p role="alert" className="text-xs text-[var(--warn)]">
          {error}
        </p>
      ) : null}

      {result ? (
        <div className="space-y-2 rounded-lg border border-[var(--border)] p-3">
          <p className="whitespace-pre-wrap text-sm">{result.answer}</p>
          <p className="text-xs muted">
            {result.searchedWeb
              ? `From the internet (${result.searches.length} ${result.searches.length === 1 ? "search" : "searches"}).`
              : "From your own records."}
          </p>
          {result.searches.length > 0 ? (
            <p className="text-xs muted">Searched: {result.searches.join(" · ")}</p>
          ) : null}
          {result.searchBudgetSpent ? (
            <p className="text-xs text-[var(--warn)]">
              Today&apos;s web searches are used up, so this answer came from your records only. It
              resets tomorrow.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
