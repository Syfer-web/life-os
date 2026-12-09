import type { SupabaseClient } from "@supabase/supabase-js";
import { MODULE_VIEWS, type RecordView } from "@/lib/module-views";
import { MODULE_BY_KEY } from "@/lib/modules";

export type SearchHit = {
  moduleKey: string;
  moduleLabel: string;
  viewLabel: string;
  table: string;
  id: string;
  /** The row's own words, already formatted for display. */
  cells: Array<{ label: string; value: string }>;
};

/**
 * Search across every module.
 *
 * The columns searched come from the same view registry that drives the module
 * pages, so a new table becomes searchable by being listed there. Matching is
 * a plain case-insensitive substring: with a personal dataset this is fast and
 * predictable, and it never ranks a row above a better one for opaque reasons.
 */

/** Columns worth matching text against. */
function textColumns(view: RecordView): string[] {
  const fromColumns = view.columns
    .filter((c) => !c.format || c.format === "text")
    .map((c) => c.key);
  const fromFields = (view.fields ?? [])
    .filter((f) => f.type === "text" || f.type === "textarea" || f.type === "select")
    .map((f) => f.key);
  return Array.from(new Set([...fromColumns, ...fromFields]));
}

export async function searchRecords(
  supabase: SupabaseClient,
  userId: string,
  query: string,
  limitPerTable = 5,
): Promise<SearchHit[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  // PostgREST builds its filter string by hand, so characters that mean
  // something to it are removed rather than escaped.
  const safe = q.replace(/[,()*]/g, " ").trim();
  if (safe.length < 2) return [];
  const pattern = `%${safe}%`;

  const jobs: Array<Promise<SearchHit[]>> = [];
  for (const [moduleKey, views] of Object.entries(MODULE_VIEWS)) {
    for (const view of views) {
      const columns = textColumns(view);
      if (columns.length === 0) continue;
      const select = Array.from(new Set(["id", ...view.columns.map((c) => c.key)])).join(",");
      jobs.push(
        (async () => {
          const { data } = await supabase
            .from(view.table)
            .select(select)
            .eq("user_id", userId)
            .or(columns.map((c) => `${c}.ilike.${pattern}`).join(","))
            .limit(limitPerTable);
          const rows = (data ?? []) as unknown as Array<Record<string, unknown>>;
          return rows.map((row) => ({
            moduleKey,
            moduleLabel: MODULE_BY_KEY[moduleKey as keyof typeof MODULE_BY_KEY]?.label ?? moduleKey,
            viewLabel: view.label,
            table: view.table,
            id: String(row.id ?? ""),
            cells: view.columns.map((c) => ({
              label: c.label,
              value: row[c.key] === null || row[c.key] === undefined ? "—" : String(row[c.key]),
            })),
          }));
        })(),
      );
    }
  }

  const settled = await Promise.all(jobs);
  return settled.flat();
}
