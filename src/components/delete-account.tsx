"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function DeleteAccount() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onDelete() {
    setPending(true);
    setError(null);
    const res = await fetch("/api/account", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ confirm }),
    });
    const body = await res.json().catch(() => ({}));
    setPending(false);
    if (!res.ok) {
      setError(body.error ?? "Could not delete the account.");
      return;
    }
    if (Array.isArray(body.filesNotRemoved) && body.filesNotRemoved.length > 0) {
      setError(
        `The account is gone, but some uploaded files could not be removed: ${body.filesNotRemoved.join(", ")}.`,
      );
      return;
    }
    router.push("/signup");
    router.refresh();
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-[44px] items-center rounded-lg border border-[var(--warn)]/40 px-4 py-2 text-sm font-medium text-[var(--warn)]"
      >
        Delete account and data
      </button>
    );
  }

  return (
    <div className="w-full space-y-3 rounded-lg border border-[var(--warn)]/40 p-4">
      <p className="text-sm">
        This deletes your account, every row in every module and every file you have uploaded. It
        cannot be undone.
      </p>
      <label className="block text-xs muted">
        Type DELETE to confirm
        <input
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          className="mt-1 min-h-[44px] w-full max-w-xs rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-sm"
        />
      </label>
      {error ? <p className="text-sm text-[var(--warn)]">{error}</p> : null}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending || confirm !== "DELETE"}
          onClick={onDelete}
          className="min-h-[44px] rounded-lg bg-[var(--warn)] px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
        >
          {pending ? "Deleting" : "Delete everything"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="min-h-[44px] rounded-lg border border-[var(--border)] px-4 py-2 text-sm"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
