import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { PERSONAL_TABLES, ownerColumn } from "@/lib/tables";

export const dynamic = "force-dynamic";

/**
 * Full data export.
 *
 * Every personal table, filtered by the signed-in user. RLS already
 * guarantees the rows are theirs; the explicit owner filter makes that
 * obvious to anyone reading this file.
 *
 * If any table fails to read, the response says so at the top level. An
 * export that quietly omits a table is worse than one that admits it.
 */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const payload: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    account: { id: user.id, email: user.email },
    tablesExported: PERSONAL_TABLES.length,
  };
  const failed: Array<{ table: string; error: string }> = [];

  for (const table of PERSONAL_TABLES) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .eq(ownerColumn(table), user.id);
    if (error) {
      failed.push({ table, error: error.message });
      continue;
    }
    payload[table] = data ?? [];
  }

  payload.incomplete = failed.length > 0;
  payload.failedTables = failed;

  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      "content-type": "application/json",
      "content-disposition": `attachment; filename="life-os-export-${new Date()
        .toISOString()
        .slice(0, 10)}.json"`,
    },
  });
}
