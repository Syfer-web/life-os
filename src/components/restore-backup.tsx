"use client";

import { useState } from "react";

type Result = {
  ok: boolean;
  tables?: number;
  rows?: number;
  failed?: Array<{ table: string; error: string | null }>;
  skipped?: string[];
  error?: string;
};

/**
 * Restore from a backup file.
 *
 * Nothing is deleted: rows are merged in by id, so a restore can only add
 * back what is missing or overwrite what has drifted.
 */
export function RestoreBackup() {
  const [state, setState] = useState<"idle" | "working" | "done" | "error">("idle");
  const [result, setResult] = useState<Result | null>(null);

  async function onFile(file: File) {
    setState("working");
    setResult(null);
    try {
      const text = await file.text();
      const res = await fetch("/api/restore", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: text,
      });
      const body = (await res.json().catch(() => ({}))) as Result;
      setResult(body);
      setState(res.ok && body.ok !== false ? "done" : "error");
    } catch {
      setResult({ ok: false, error: "That file could not be read." });
      setState("error");
    }
  }

  return (
    <div className="space-y-2">
      <label className="block text-xs muted" htmlFor="restore_file">
        Restore from a backup file
      </label>
      <input
        id="restore_file"
        type="file"
        accept="application/json,.json"
        disabled={state === "working"}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void onFile(file);
        }}
        className="block w-full text-sm file:mr-3 file:min-h-[44px] file:rounded-lg file:border file:border-[var(--border)] file:bg-transparent file:px-4 file:py-2 file:text-sm file:font-medium"
      />

      {state === "working" ? (
        <p role="status" className="text-xs muted">
          Restoring…
        </p>
      ) : null}

      {state === "done" && result ? (
        <p role="status" className="text-xs text-[var(--good)]">
          Restored {result.rows ?? 0} rows across {result.tables ?? 0} tables. Nothing was deleted.
          {result.skipped && result.skipped.length > 0
            ? ` Skipped ${result.skipped.join(", ")}: their files are not in the backup.`
            : ""}
        </p>
      ) : null}

      {state === "error" && result ? (
        <div role="alert" className="space-y-1 text-xs text-[var(--warn)]">
          <p>{result.error ?? "Some tables could not be restored."}</p>
          {(result.failed ?? []).map((f) => (
            <p key={f.table}>
              {f.table}: {f.error}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
