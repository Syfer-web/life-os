import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { listBackups, runBackup } from "@/lib/backup";

export const dynamic = "force-dynamic";

/**
 * Backups.
 *
 * Two callers, two auth paths:
 *  - the nightly schedule, which sends the cron secret and triggers a backup
 *    of every account;
 *  - the signed-in owner, who gets a list of their own backups and a
 *    short-lived download link.
 */
export async function GET(request: Request) {
  const auth = request.headers.get("authorization") ?? "";
  const cronSecret = process.env.CRON_SECRET;

  if (cronSecret && auth === `Bearer ${cronSecret}`) {
    try {
      const result = await runBackup();
      return NextResponse.json({ ok: true, ...result });
    } catch (error) {
      return NextResponse.json(
        { ok: false, error: error instanceof Error ? error.message : "Backup failed" },
        { status: 500 },
      );
    }
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  try {
    const files = await listBackups(user.id);
    return NextResponse.json({ ok: true, files });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Could not list backups" },
      { status: 500 },
    );
  }
}
