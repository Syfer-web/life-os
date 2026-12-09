"use client";

import { useActionState } from "react";
import { markBillPaid } from "@/app/(app)/actions";

type ActionState =
  | { ok: boolean; error?: string; next?: string; name?: string }
  | null;

/**
 * Marks a bill paid and rolls its due date forward, then says what the new
 * date is. A bill's stored date never moved on its own, so a paid bill used
 * to sit in "due soon" until it was edited by hand.
 */
export function MarkPaidButton({
  table,
  id,
  name,
}: {
  table: string;
  id: string;
  name: string;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    async (_prev: ActionState, fd: FormData) => markBillPaid(fd),
    null,
  );

  return (
    <form action={formAction} className="inline">
      <input type="hidden" name="table" value={table} />
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        aria-label={`Mark ${name} paid`}
        className="min-h-[44px] min-w-[44px] px-2 text-xs muted underline underline-offset-4 transition hover:text-[var(--good)] disabled:opacity-50"
      >
        {pending ? "Saving" : "Paid"}
      </button>
      {state?.error ? (
        <p role="alert" className="text-xs text-[var(--warn)]">
          {state.error}
        </p>
      ) : null}
      {state?.ok ? (
        <p role="status" className="text-xs text-[var(--good)]">
          Next due {state.next}.
        </p>
      ) : null}
    </form>
  );
}
