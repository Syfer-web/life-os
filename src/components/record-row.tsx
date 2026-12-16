"use client";

import { useActionState, useState } from "react";
import { updateRecord } from "@/app/(app)/actions";
import { DeleteRecordButton } from "@/components/delete-record";
import { MarkPaidButton } from "@/components/mark-paid";
import { formatCell } from "@/lib/format-cell";
import { localDateTimeIn } from "@/lib/date";
import type { ViewColumn, ViewField } from "@/lib/module-views";

type ActionState = { ok: boolean; error?: string } | null;

const INPUT =
  "mt-1 w-full min-h-[44px] rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-base";
const PRIMARY =
  "min-h-[44px] shrink-0 rounded-lg bg-[var(--navy)] px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50 dark:bg-white dark:text-[var(--navy)]";
const QUIET =
  "min-h-[44px] min-w-[44px] px-2 text-xs muted underline underline-offset-4 transition hover:text-[var(--ink)] disabled:opacity-50";

/** The value a stored row should pre-fill a field with. */
function initial(field: ViewField, value: unknown, timezone: string): string {
  if (value === null || value === undefined) return "";
  if (field.type === "datetime") return localDateTimeIn(String(value), timezone);
  if (field.type === "date") return String(value).slice(0, 10);
  if (field.type === "time") return String(value).slice(0, 5);
  if (field.type === "checkbox") return value ? "on" : "";
  return String(value);
}

/**
 * One record: the row itself, plus an inline editor that opens beneath it.
 *
 * Editing in place beats removing and re-adding, which is what the app
 * required until now.
 */
export function RecordRow({
  table,
  columns,
  fields,
  row,
  currency,
  timezone,
  label,
  markPaid,
  shared,
}: {
  table: string;
  columns: ViewColumn[];
  fields?: ViewField[];
  row: Record<string, unknown>;
  currency: string;
  timezone: string;
  label: string;
  markPaid?: boolean;
  /** A shared reference row belongs to nobody, so it offers no controls. */
  shared?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    async (_prev: ActionState, fd: FormData) => updateRecord(fd),
    null,
  );

  // Name the row by its first word-like column, so "Remove" reads as
  // "Remove Renew home insurance" rather than "Remove 2026-12-20".
  const nameColumn =
    columns.find((c) => !c.format || c.format === "text") ?? columns[0];
  const name = String(row[nameColumn?.key] ?? label);

  return (
    <>
      <tr className="border-b border-[var(--border)]/60 last:border-b-0 hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
        {columns.map((c) => (
          <td key={c.key} className="py-2.5 pr-4 align-top tabular-nums">
            {formatCell(row[c.key], c.format, currency)}
          </td>
        ))}
        {shared ? null : (
          <td className="sticky right-0 bg-[var(--surface)] py-2.5 pl-3 text-right align-top">
            <div className="flex justify-end gap-1">
              {markPaid ? (
                <MarkPaidButton table={table} id={String(row.id ?? "")} name={name} />
              ) : null}
              {fields ? (
                <button
                  type="button"
                  onClick={() => setEditing((v) => !v)}
                  aria-expanded={editing}
                  className={QUIET}
                >
                  {editing ? "Cancel" : "Edit"}
                </button>
              ) : null}
              <DeleteRecordButton table={table} id={String(row.id ?? "")} name={name} />
            </div>
          </td>
        )}
      </tr>

      {editing && fields ? (
        <tr className="border-b border-[var(--border)]/60">
          <td colSpan={columns.length + 1} className="p-3">
            <form action={formAction} noValidate className="space-y-3">
              <input type="hidden" name="table" value={table} />
              <input type="hidden" name="id" value={String(row.id ?? "")} />
              <div className="grid gap-3 sm:grid-cols-2">
                {fields.map((f) => {
                  const id = `${table}_edit_${f.key}`;
                  const value = initial(f, row[f.key], timezone);
                  if (f.type === "checkbox") {
                    return (
                      <label key={f.key} htmlFor={id} className="flex min-h-[44px] items-center gap-2 text-sm">
                        <input
                          id={id}
                          name={f.key}
                          type="checkbox"
                          defaultChecked={Boolean(row[f.key])}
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
                        <select id={id} name={f.key} required={f.required} className={INPUT} defaultValue={value}>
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
                          defaultValue={value}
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
                          defaultValue={value}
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
                  {pending ? "Saving" : "Save changes"}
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
          </td>
        </tr>
      ) : null}
    </>
  );
}
