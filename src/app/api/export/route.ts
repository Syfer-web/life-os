import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { MODULES } from "@/lib/modules";

export const dynamic = "force-dynamic";

/**
 * Full data export.
 *
 * Every personal table, filtered by the signed-in user. RLS already
 * guarantees the rows are theirs; the explicit user_id filter makes that
 * obvious to anyone reading this file.
 */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const tables = Array.from(
    new Set([
      "profiles",
      ...MODULES.flatMap((m) => m.tables),
      "module_settings",
      "daily_tasks",
      "reminders",
      "weight_milestones",
      "coach_messages",
      "documents",
      "progress_photos",
    ]),
  );

  const payload: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    account: { id: user.id, email: user.email },
  };

  for (const table of tables) {
    const column = table === "profiles" ? "id" : "user_id";
    const { data, error } = await supabase.from(table).select("*").eq(column, user.id);
    if (error) {
      payload[table] = { error: error.message };
      continue;
    }
    payload[table] = data ?? [];
  }

  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      "content-type": "application/json",
      "content-disposition": `attachment; filename="life-os-export-${new Date()
        .toISOString()
        .slice(0, 10)}.json"`,
    },
  });
}
