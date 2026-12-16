"use client";

import { useActionState, useEffect, useRef, useTransition, type FormEvent } from "react";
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
export function RecordForm({
  table,
  label,
  fields,
  today,
}: {
  table: string;
  label: string;
  fields: ViewField[];
  /** Today in the owner's time zone, for fields marked defaultToday. */
  today?: string;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    async (_prev: ActionState, fd: FormData) => addRecord(fd),
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const [, startTransition] = useTransition();

  // React resets a <form action={...}> after every submission, including one
  // the server rejected. A validation error therefore wiped everything the
  // person had typed and they had to enter it all again. Submitting through
  // onSubmit keeps the values until the save actually succeeds.
  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => formAction(fd));
  }

  // Clearing only on success also puts a defaultToday date back to today, so
  // the next entry starts from the right day rather than the one just saved.
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    // noValidate: the browser's own "this field is required" bubble is easy to
    // miss on a phone and would hide the server's plain-language message. The
    // action validates every field itself and answers with wording the user can
    // act on, so the native bubble is turned off and the `required` attributes
    // are left in place for screen readers only.
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="mt-3 space-y-3">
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
                  defaultValue={f.defaultToday && f.type === "date" ? today : undefined}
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
