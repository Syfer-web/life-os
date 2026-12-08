"use client";

import { useActionState } from "react";
import { askAssistant } from "@/app/(app)/actions";

type ActionState = { ok: boolean; error?: string } | null;

const INPUT =
  "min-h-[48px] w-full rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-base";
const PRIMARY =
  "min-h-[48px] shrink-0 rounded-lg bg-[var(--navy)] px-5 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50 dark:bg-white dark:text-[var(--navy)]";

/**
 * The question box.
 *
 * Answers come from the person's own rows, so the reply under the box is a
 * calculation, not a guess. The suggestions are the questions that are
 * actually supported.
 */
export function AskForm({ suggestions }: { suggestions: string[] }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    async (_prev: ActionState, fd: FormData) => askAssistant(fd),
    null,
  );

  return (
    <form action={formAction} className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input
          key={state?.ok ? "answered" : "fresh"}
          name="question"
          maxLength={200}
          aria-label="Ask a question about your data"
          placeholder="Ask about your money, weight, food, sleep or what is due"
          className={INPUT}
        />
        <button type="submit" disabled={pending} className={PRIMARY}>
          {pending ? "Working" : "Ask"}
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {suggestions.map((s) => (
          <button
            key={s}
            type="submit"
            name="suggestion"
            value={s}
            disabled={pending}
            className="min-h-[44px] rounded-full border border-[var(--border)] px-3 text-xs muted transition hover:bg-black/5 dark:hover:bg-white/5"
          >
            {s}
          </button>
        ))}
      </div>

      {state?.error ? (
        <p role="alert" className="text-xs text-[var(--warn)]">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
