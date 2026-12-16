"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

const INPUT =
  "mt-1 min-h-[44px] w-full max-w-xs rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-sm";

/** Short enough to be remembered, long enough not to be guessed. */
const MIN_LENGTH = 8;

/**
 * Change the password on the signed-in account.
 *
 * The current password is asked for even though Supabase would accept a change
 * from an active session alone. Without it, anyone who picks up an unlocked
 * phone could lock the owner out of their own account.
 */
export function ChangePassword({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  function reset() {
    setCurrent("");
    setNext("");
    setConfirm("");
    setError(null);
    setDone(false);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setDone(false);

    if (next.length < MIN_LENGTH) {
      setError(`Use at least ${MIN_LENGTH} characters.`);
      return;
    }
    if (next !== confirm) {
      setError("The two new passwords do not match.");
      return;
    }
    if (next === current) {
      setError("The new password is the same as the current one.");
      return;
    }

    setPending(true);
    const supabase = createClient();

    // Proves the current password before anything is changed, so a wrong guess
    // leaves the account exactly as it was.
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password: current,
    });
    if (signInError) {
      setPending(false);
      setError("That is not your current password.");
      return;
    }

    const { error: updateError } = await supabase.auth.updateUser({ password: next });
    setPending(false);
    if (updateError) {
      setError(updateError.message || "The password could not be changed.");
      return;
    }

    // Close the form so the confirmation is visible: it only renders in the
    // collapsed view, so leaving the form open would show an empty form and no
    // sign that anything happened.
    reset();
    setDone(true);
    setOpen(false);
  }

  if (!open) {
    return (
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => {
            reset();
            setOpen(true);
          }}
          className="inline-flex min-h-[44px] items-center rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-medium transition hover:bg-black/5 dark:hover:bg-white/5"
        >
          Change password
        </button>
        {done ? (
          <p role="status" className="text-sm text-[var(--good)]">
            Your password has been changed. Use the new one next time you sign in.
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="w-full space-y-3 rounded-lg border border-[var(--border)] p-4">
      <p className="text-sm">
        You will stay signed in on this device. Other devices will need the new password.
      </p>

      <label className="block text-xs muted">
        Current password
        <input
          type="password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          autoComplete="current-password"
          className={INPUT}
        />
      </label>

      <label className="block text-xs muted">
        New password
        <input
          type="password"
          value={next}
          onChange={(e) => setNext(e.target.value)}
          autoComplete="new-password"
          className={INPUT}
        />
      </label>

      <label className="block text-xs muted">
        New password again
        <input
          type="password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="new-password"
          className={INPUT}
        />
      </label>

      <p className="text-xs muted">At least {MIN_LENGTH} characters.</p>

      {error ? (
        <p role="alert" className="text-sm text-[var(--warn)]">
          {error}
        </p>
      ) : null}

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="min-h-[44px] rounded-lg bg-[var(--navy)] px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-40 dark:bg-white dark:text-[var(--navy)]"
        >
          {pending ? "Changing" : "Change password"}
        </button>
        <button
          type="button"
          onClick={() => {
            reset();
            setOpen(false);
          }}
          className="min-h-[44px] rounded-lg border border-[var(--border)] px-4 py-2 text-sm"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
