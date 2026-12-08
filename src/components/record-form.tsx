"use client";

import { useActionState } from "react";
import { addRecord } from "@/app/(app)/actions";
import type { ViewField } from "@/lib/module-views";

type ActionState = { ok: boolean; error?: string } | null;

const INPUT =
  "mt-1 w-full min-h-[44px] rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-base";
const PRIMARY =
  "min-h-[44px] shrink-0 rounded-lg bg-[var(--navy)] px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50 dark:bg-white dark:text-[var(--navy)]";

/**
 * The "add a record" form for one table.
 *
 * It is generated from the view definition, so a table gains an entry form by
 * declaring its fields in module-views.ts - there is no second place to keep
 * in step. The server re-validates everything; this form only decides which
 * control to draw.
 */
export function RecordForm({ table, label, fields }: { table: string; label: string; fields: ViewField[] }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    async (_prev: ActionState, fd: FormData) => addRecord(fd),
    null,
  );

  return (
    <form action={formAction} className="mt-3 space-y-3">
      <input type="hidden" name="table" value={table} />
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map((f) => {
          const id = `${table}_${f.key}`;
          if (f.type === "checkbox") {
            return (
              <label key={f.key} htmlFor={id} className="flex min-h-[44px] items-center gap-2 text-sm">
                <input
                  id={id}
                  name={f.key}
                  type="checkbox"
                  className="h-5 w-5 accent-[var(--good)]"
                />
                {f.label}
              </label>
            );
          }
          return (
            <label key={f.key} htmlFor={id} className="text-xs muted">
              {f.label}
              {f.required ? <span className="text-[var(--warn)]"> *</span> : null}
              {f.type === "select" ? (
                <select id={id} name={f.key} required={f.required} className={INPUT} defaultValue="">
                  <option value="">Choose…</option>
                  {(f.options ?? []).map((o) => (
                    <option key={o} value={o}>
                      {o.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
              ) : f.type === "textarea" ? (
                <textarea
                  id={id}
                  name={f.key}
                  required={f.required}
                  placeholder={f.placeholder}
                  rows={2}
                  className={INPUT}
                />
              ) : (
                <input
                  id={id}
                  name={f.key}
                  type={
                    f.type === "money" || f.type === "number"
                      ? "number"
                      : f.type === "date"
                        ? "date"
                        : f.type === "datetime"
                          ? "datetime-local"
                          : f.type === "time"
                            ? "time"
                            : "text"
                  }
                  step={f.step ?? (f.type === "money" ? "0.01" : undefined)}
                  required={f.required}
                  placeholder={f.placeholder}
                  className={INPUT}
                />
              )}
            </label>
          );
        })}
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={PRIMARY}>
          {pending ? "Saving" : `Add ${label.toLowerCase()}`}
        </button>
        {state?.error ? (
          <p role="alert" className="text-xs text-[var(--warn)]">
            {state.error}
          </p>
        ) : null}
        {state?.ok ? (
          <p role="status" className="text-xs text-[var(--good)]">
            Saved.
          </p>
        ) : null}
      </div>
    </form>
  );
}
