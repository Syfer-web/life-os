"use client";

import { useState, useTransition } from "react";
import { addFoodEntries } from "@/app/(app)/actions";

const INPUT =
  "mt-1 w-full min-h-[44px] rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-base";
const PRIMARY =
  "min-h-[44px] shrink-0 rounded-lg bg-[var(--navy)] px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50 dark:bg-white dark:text-[var(--navy)]";
const QUIET =
  "min-h-[44px] shrink-0 rounded-lg border border-[var(--border)] px-4 py-2 text-sm transition hover:opacity-80 disabled:opacity-50";

const MEALS = ["breakfast", "lunch", "afternoon_snack", "dinner", "snack"] as const;

type Entry = {
  logged_on: string;
  meal_category: (typeof MEALS)[number];
  name: string;
  quantity: number;
  unit: string;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  note: string | null;
};

/**
 * A badge for an entry the assistant is not sure about.
 *
 * The note carries the assistant's own words about where a figure came from
 * and how it read something unclear, so the wording is matched rather than
 * taken on trust: "estimated" means the figure was worked out, "assumed"
 * means a word in the note was read one way when it could have been read
 * another.
 */
function flagFor(note: string | null): "estimated" | "assumed" | null {
  if (!note) return null;
  const text = note.toLowerCase();
  // An interpretation matters more than an estimate: if the assistant had to
  // decide what a word meant, that is the thing worth checking.
  if (/assum|unclear|ambiguous|maybe|possibly|read .* as|could be|either/.test(text)) {
    return "assumed";
  }
  if (/estimat|approx|roughly|guessed/.test(text)) return "estimated";
  return null;
}

const MEAL_LABEL: Record<string, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  afternoon_snack: "Afternoon snack",
  dinner: "Dinner",
  snack: "Snack",
};

/**
 * Say what you ate; the assistant works out the calories and protein, you
 * check it, then it saves.
 *
 * Nothing is written until the owner confirms. The numbers come back as an
 * editable list rather than a fixed form, because one note can cover a whole
 * day of meals. The searches the assistant ran are shown, so a figure traced
 * to a menu page can be checked and a figure it estimated can be spotted.
 *
 * Each entry collapses to one line by default. A day of food can be ten
 * entries, and ten open forms on a phone is a long scroll for a check that
 * mostly only needs reading. The figures are tapped open when one needs
 * changing.
 */
export function AiFoodPrompt() {
  const [text, setText] = useState("");
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [searches, setSearches] = useState<string[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [dropped, setDropped] = useState(0);
  const [pending, startTransition] = useTransition();

  async function parse() {
    const note = text.trim();
    if (!note) return;
    setParsing(true);
    setError(null);
    setSaved(null);
    try {
      const res = await fetch("/api/ai/food", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: note }),
      });
      const body = (await res.json()) as {
        proposal?: { entries?: Entry[] };
        searches?: string[];
        dropped?: number;
        error?: string;
      };
      if (!res.ok || !body.proposal?.entries?.length) {
        setError(body.error ?? "The assistant could not read that. Try saying it more plainly.");
        return;
      }
      setEntries(body.proposal.entries);
      setSearches(body.searches ?? []);
      setDropped(body.dropped ?? 0);
      setOpen(null);
    } catch {
      setError("Could not reach the assistant. Check your connection.");
    } finally {
      setParsing(false);
    }
  }

  function update(index: number, key: keyof Entry, value: string) {
    setEntries((current) => {
      if (!current) return current;
      const next = [...current];
      const row = { ...next[index] };
      if (key === "note") {
        row.note = value;
      } else if (key === "meal_category") {
        row.meal_category = value as Entry["meal_category"];
      } else if (key === "logged_on" || key === "name" || key === "unit") {
        (row as Record<string, unknown>)[key] = value;
      } else {
        const parsed = Number.parseFloat(value);
        (row as Record<string, unknown>)[key] = Number.isFinite(parsed) ? parsed : 0;
      }
      next[index] = row;
      return next;
    });
  }

  function save() {
    if (!entries) return;
    startTransition(async () => {
      const result = await addFoodEntries(entries);
      if (result?.error) {
        setError(result.error);
        return;
      }
      setSaved(`${entries.length} ${entries.length === 1 ? "entry" : "entries"} saved.`);
      setEntries(null);
      setSearches([]);
      setText("");
    });
  }

  const totalKcal = entries?.reduce((sum, e) => sum + (e.kcal || 0), 0) ?? 0;
  const totalProtein = entries?.reduce((sum, e) => sum + (e.protein_g || 0), 0) ?? 0;

  return (
    <div id="ai_food_prompt" className="mt-3 space-y-3">
      <label htmlFor="ai_food_note" className="block text-xs muted">
        Or just say what you ate
        <textarea
          id="ai_food_note"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          maxLength={2000}
          placeholder="Veggie sausage and egg roti at Dishoom, about £13. Then a third of a box of cheese pasta and one and a half chicken thighs."
          className={INPUT}
        />
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={parse} disabled={parsing || !text.trim()} className={PRIMARY}>
          {parsing ? "Working it out…" : "Work out the entries"}
        </button>
        {error ? (
          <p role="alert" className="text-xs text-[var(--warn)]">
            {error}
          </p>
        ) : null}
        {saved ? (
          <p role="status" className="text-xs text-[var(--good)]">
            {saved}
          </p>
        ) : null}
      </div>

      {entries ? (
        <div className="space-y-3">
          <p className="text-xs muted">
            Check this before saving. Tap an entry to change it.
          </p>
          <p className="text-xs muted">
            Every figure is an estimate. <span className="font-medium">Estimated</span> or{" "}
            <span className="font-medium">assumed</span> means the assistant worked it out
            rather than finding it - tap that entry and correct it.
          </p>
          {dropped > 0 ? (
            <p role="status" className="text-xs text-[var(--warn)]">
              {dropped === 1 ? "One item" : `${dropped} items`} could not be read and{" "}
              {dropped === 1 ? "was" : "were"} left out. Add {dropped === 1 ? "it" : "them"} by
              hand if something is missing.
            </p>
          ) : null}

          {searches.length > 0 ? (
            <details className="rounded-lg border border-[var(--border)] p-3">
              <summary className="cursor-pointer text-xs muted">
                Looked up {searches.length} {searches.length === 1 ? "source" : "sources"}
              </summary>
              <ul className="mt-2 list-disc pl-5 text-xs muted">
                {searches.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </details>
          ) : null}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <span className="font-medium">
              {totalKcal.toLocaleString("en-GB")} kcal
            </span>
            <span className="muted">{Math.round(totalProtein)} g protein</span>
            <span className="muted">
              {entries.length} {entries.length === 1 ? "entry" : "entries"}
            </span>
          </div>

          {entries.map((entry, index) => {
            const isOpen = open === index;
            return (
              <div key={index} className="rounded-lg border border-[var(--border)]">
                <div className="flex items-stretch">
                  <button
                    type="button"
                    onClick={() => setOpen(isOpen ? null : index)}
                    aria-expanded={isOpen}
                    className="flex min-h-[56px] min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="min-w-0 flex-1 line-clamp-2 text-sm font-medium">{entry.name}</span>
                        {flagFor(entry.note) ? (
                          <span className="shrink-0 rounded-full border border-[var(--border)] px-1.5 py-0.5 text-[10px] uppercase tracking-wide muted">
                            {flagFor(entry.note)}
                          </span>
                        ) : null}
                      </span>
                      <span className="block line-clamp-1 text-xs muted">
                        {MEAL_LABEL[entry.meal_category] ?? entry.meal_category} ·{" "}
                        {entry.quantity} {entry.unit} · {entry.kcal} kcal · {entry.protein_g} g protein
                      </span>
                    </span>
                    <span aria-hidden className="shrink-0 text-xs muted">
                      {isOpen ? "▴" : "▸"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEntries(entries.filter((_, i) => i !== index))}
                    className="min-h-[56px] shrink-0 rounded-lg px-3 text-xs muted underline"
                  >
                    Remove
                  </button>
                </div>

                {isOpen ? (
                  <div className="border-t border-[var(--border)] p-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="text-xs muted">
                        Food
                        <input
                          value={entry.name}
                          onChange={(e) => update(index, "name", e.target.value)}
                          className={INPUT}
                        />
                      </label>
                      <label className="text-xs muted">
                        Date
                        <input
                          type="date"
                          value={entry.logged_on}
                          onChange={(e) => update(index, "logged_on", e.target.value)}
                          className={INPUT}
                        />
                      </label>
                      <label className="text-xs muted">
                        Meal
                        <select
                          value={entry.meal_category}
                          onChange={(e) => update(index, "meal_category", e.target.value)}
                          className={INPUT}
                        >
                          {MEALS.map((m) => (
                            <option key={m} value={m}>
                              {MEAL_LABEL[m]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="text-xs muted">
                          Amount
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={entry.quantity}
                            onChange={(e) => update(index, "quantity", e.target.value)}
                            className={INPUT}
                          />
                        </label>
                        <label className="text-xs muted">
                          Unit
                          <input
                            value={entry.unit}
                            onChange={(e) => update(index, "unit", e.target.value)}
                            className={INPUT}
                          />
                        </label>
                      </div>
                      <label className="text-xs muted">
                        Calories
                        <input
                          type="number"
                          step="1"
                          min="0"
                          value={entry.kcal}
                          onChange={(e) => update(index, "kcal", e.target.value)}
                          className={INPUT}
                        />
                      </label>
                      <label className="text-xs muted">
                        Protein (g)
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          value={entry.protein_g}
                          onChange={(e) => update(index, "protein_g", e.target.value)}
                          className={INPUT}
                        />
                      </label>
                      <label className="text-xs muted">
                        Carbs (g)
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          value={entry.carbs_g}
                          onChange={(e) => update(index, "carbs_g", e.target.value)}
                          className={INPUT}
                        />
                      </label>
                      <label className="text-xs muted">
                        Fat (g)
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          value={entry.fat_g}
                          onChange={(e) => update(index, "fat_g", e.target.value)}
                          className={INPUT}
                        />
                      </label>
                      <label className="text-xs muted sm:col-span-2">
                        Note
                        <input
                          value={entry.note ?? ""}
                          onChange={(e) => update(index, "note", e.target.value)}
                          placeholder="estimated, cost £13, and so on"
                          className={INPUT}
                        />
                      </label>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={save} disabled={pending} className={PRIMARY}>
              {pending
                ? "Saving"
                : `Save ${entries.length} ${entries.length === 1 ? "entry" : "entries"}`}
            </button>
            <button
              type="button"
              onClick={() => {
                setEntries(null);
                setSearches([]);
                setError(null);
                setOpen(null);
              }}
              className={QUIET}
            >
              Discard
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
