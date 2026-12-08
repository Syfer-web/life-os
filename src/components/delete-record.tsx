"use client";

import { useActionState } from "react";
import { deleteRecord } from "@/app/(app)/actions";

type ActionState = { ok: boolean; error?: string } | null;

/**
 * Removes one row and says so if it fails.
 *
 * A plain form post would have to return void, which means a failed delete
 * would look exactly like a successful one that quietly did nothing.
 */
export function DeleteRecordButton({
  table,
  id,
  name,
}: {
  table: string;
  id: string;
  name: string;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    async (_prev: ActionState, fd: FormData) => deleteRecord(fd),
    null,
  );

  return (
    <form action={formAction} className="inline">
      <input type="hidden" name="table" value={table} />
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        aria-label={`Remove ${name}`}
        className="min-h-[44px] px-2 text-xs muted underline underline-offset-4 transition hover:text-[var(--warn)] disabled:opacity-50"
      >
        {pending ? "Removing" : "Remove"}
      </button>
      {state?.error ? (
        <p role="alert" className="text-xs text-[var(--warn)]">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
