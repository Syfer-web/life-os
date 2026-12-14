"use client";

import { useState, useTransition, type FormEvent } from "react";
import { addRecord } from "@/app/(app)/actions";

const INPUT =
  "mt-1 w-full min-h-[44px] rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-base";
const PRIMARY =
  "min-h-[44px] shrink-0 rounded-lg bg-[var(--navy)] px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50 dark:bg-white dark:text-[var(--navy)]";
const QUIET =
  "min-h-[44px] shrink-0 rounded-lg border border-[var(--border)] px-4 py-2 text-sm transition hover:opacity-80 disabled:opacity-50";

type Proposal = {
  logged_on: string;
  weight_kg: number | null;
  kcal_min: number | null;
  kcal_max: number | null;
  note: string | null;
};

/**
 * Type or say what you logged; the assistant fills the form, you check it.
 *
 * The parse call returns a proposal and nothing else. This component never
 * saves on the model's word: it shows what was understood as an ordinary
 * editable form, and the save goes through the same validated server action
 * the manual form uses. A misheard number is corrected here, before it reaches
 * the history, instead of being found in it later.
 */
export function AiWeightPrompt() {
  const [text, setText] = useState("");
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  async function parse() {
    const note = text.trim();
    if (!note) return;
    setParsing(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch("/api/ai/parse", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: note }),
      });
      const body = (await res.json()) as { proposal?: Proposal; error?: string };
      if (!res.ok || !body.proposal) {
        setError(body.error ?? "The assistant could not read that. Try saying it more plainly.");
        return;
      }
      setProposal(body.proposal);
    } catch {
      setError("Could not reach the assistant. Check your connection.");
    } finally {
      setParsing(false);
    }
  }

  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set("table", "weight_entries");
    startTransition(async () => {
      const result = await addRecord(fd);
      if (result?.error) {
        setError(result.error);
        return;
      }
      setSaved(true);
      setProposal(null);
      setText("");
    });
  }

  return (
    <div className="mt-3 space-y-3">
      <label htmlFor="ai_weight_note" className="block text-xs muted">
        Or just say what you logged
        <textarea
          id="ai_weight_note"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          maxLength={500}
          placeholder="95.3 this morning, about 1530 to 1840"
          className={INPUT}
        />
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={parse} disabled={parsing || !text.trim()} className={PRIMARY}>
          {parsing ? "Reading…" : "Fill the form"}
        </button>
        {error ? (
          <p role="alert" className="text-xs text-[var(--warn)]">
            {error}
          </p>
        ) : null}
        {saved ? (
          <p role="status" className="text-xs text-[var(--good)]">
            Saved.
          </p>
        ) : null}
      </div>

      {proposal ? (
        <form onSubmit={save} className="rounded-lg border border-[var(--border)] p-3">
          <p className="text-xs muted">
            Check this before saving. You can change anything.
          </p>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <label htmlFor="ai_logged_on" className="text-xs muted">
              Date
              <input
                id="ai_logged_on"
                name="logged_on"
                type="date"
                required
                defaultValue={proposal.logged_on}
                className={INPUT}
              />
            </label>
            <label htmlFor="ai_weight_kg" className="text-xs muted">
              Weight (kg)
              <input
                id="ai_weight_kg"
                name="weight_kg"
                type="number"
                step="0.05"
                defaultValue={proposal.weight_kg ?? ""}
                className={INPUT}
              />
            </label>
            <label htmlFor="ai_kcal_min" className="text-xs muted">
              Calories low
              <input
                id="ai_kcal_min"
                name="kcal_min"
                type="number"
                defaultValue={proposal.kcal_min ?? ""}
                className={INPUT}
              />
            </label>
            <label htmlFor="ai_kcal_max" className="text-xs muted">
              Calories high
              <input
                id="ai_kcal_max"
                name="kcal_max"
                type="number"
                defaultValue={proposal.kcal_max ?? ""}
                className={INPUT}
              />
            </label>
            <label htmlFor="ai_note" className="text-xs muted sm:col-span-2">
              Note
              <input
                id="ai_note"
                name="note"
                type="text"
                defaultValue={proposal.note ?? ""}
                className={INPUT}
              />
            </label>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <button type="submit" disabled={pending} className={PRIMARY}>
              {pending ? "Saving" : "Save this entry"}
            </button>
            <button
              type="button"
              onClick={() => {
                setProposal(null);
                setError(null);
              }}
              className={QUIET}
            >
              Discard
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
