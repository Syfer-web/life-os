import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { PERSONAL_TABLES, ownerColumn } from "@/lib/tables";

export const dynamic = "force-dynamic";

/**
 * Tables whose rows point at uploaded files. The backup contains the rows but
 * not the files, so restoring them would leave records that open onto nothing.
 */
const SKIPPED = new Set(["documents", "progress_photos"]);

/**
 * Restores allowed per owner per day.
 *
 * Restore upserts across every personal table, so it is the one write route
 * with no natural ceiling. The count lives in public.ai_usage alongside the AI
 * allowances, which is durable across serverless instances - an in-memory
 * counter would reset on every cold start and cap nothing.
 */
const RESTORE_LIMIT = 5;

type TableResult = { table: string; rows: number; error: string | null };

/**
 * Restore from a backup file.
 *
 * Rows are upserted by id, so restoring never deletes anything that is not in
 * the file and never duplicates what is already there. Ownership is forced to
 * the signed-in person on every row, and the database refuses anything else.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { data: allowed, error: usageError } = await supabase.rpc("bump_ai_usage", {
    p_kind: "restore",
    p_limit: RESTORE_LIMIT,
  });
  if (usageError) {
    console.error("[restore] usage check failed", usageError.message);
    return NextResponse.json(
      { error: "Could not check the daily limit. Try again." },
      { status: 500 },
    );
  }
  if (allowed !== true) {
    return NextResponse.json(
      {
        error: `That is ${RESTORE_LIMIT} restores for today. The limit resets overnight, and your data is unchanged.`,
      },
      { status: 429 },
    );
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "That file is not a LIFE OS backup." }, { status: 400 });
  }

  const imported: TableResult[] = [];
  const skipped: string[] = [];

  for (const table of PERSONAL_TABLES) {
    const rows = (body as Record<string, unknown>)[table];
    if (!Array.isArray(rows)) continue;
    if (SKIPPED.has(table)) {
      skipped.push(table);
      continue;
    }

    const cleaned = rows
      .filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === "object")
      .map((r) => ({ ...r, [ownerColumn(table)]: user.id }));

    if (cleaned.length === 0) {
      imported.push({ table, rows: 0, error: null });
      continue;
    }

    const { error } = await supabase.from(table).upsert(cleaned, { onConflict: "id" });
    imported.push({ table, rows: cleaned.length, error: error?.message ?? null });
  }

  const failed = imported.filter((t) => t.error);
  return NextResponse.json({
    ok: failed.length === 0,
    tables: imported.length,
    rows: imported.reduce((sum, t) => sum + t.rows, 0),
    failed,
    skipped,
  });
}
