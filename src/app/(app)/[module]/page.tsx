import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { MODULE_BY_KEY, isModuleKey } from "@/lib/modules";
import { MODULE_VIEWS, type RecordView, type ViewColumn } from "@/lib/module-views";
import { money } from "@/lib/date";
import { shortTime } from "@/lib/health";
import { PageHero, SectionLabel } from "@/components/page-hero";
import { RecordForm } from "@/components/record-form";
import { DeleteRecordButton } from "@/components/delete-record";

export const dynamic = "force-dynamic";

/**
 * Module page.
 *
 * Every module route reads its own tables, so the architecture is real rather
 * than planned. Where a module has a view defined the page lists the records
 * themselves; where it does not, it says so instead of showing a number that
 * was never entered.
 */

function formatCell(value: unknown, format: ViewColumn["format"], currency: string): string {
  if (value === null || value === undefined || value === "") return "—";
  switch (format) {
    case "money":
      return money(Number(value), currency);
    case "number":
      return Number(value).toLocaleString("en-GB");
    case "date":
      return String(value).slice(0, 10);
    case "time":
      return shortTime(String(value)) ?? String(value);
    case "bool":
      return value ? "Yes" : "No";
    default:
      return String(value);
  }
}

async function loadView(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  view: RecordView,
) {
  // `id` is always fetched so a row can be removed, even though it is not shown.
  const select = ["id", ...view.columns.map((c) => c.key)].join(",");
  const { data, error } = await supabase
    .from(view.table)
    .select(select)
    .eq("user_id", userId)
    .order(view.orderBy, { ascending: view.ascending ?? false })
    .limit(view.limit ?? 10);
  return { view, rows: (data ?? []) as unknown as Array<Record<string, unknown>>, error };
}

export default async function ModulePage({
  params,
}: {
  params: Promise<{ module: string }>;
}) {
  const { module } = await params;
  if (!isModuleKey(module) || module === "today") notFound();
  const def = MODULE_BY_KEY[module];

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: setting }, { data: profile }] = await Promise.all([
    supabase
      .from("module_settings")
      .select("enabled")
      .eq("user_id", user.id)
      .eq("module_key", module)
      .maybeSingle(),
    supabase.from("profiles").select("currency").eq("id", user.id).maybeSingle(),
  ]);
  const currency = (profile?.currency as string) || "GBP";

  if (setting && setting.enabled === false) {
    return (
      <div className="space-y-6">
        <PageHero eyebrow="Module" title={def.label} subtitle={def.blurb} />
        <div className="card p-6">
          <p className="text-sm muted">
            This module is switched off. Turn it back on in{" "}
            <Link href="/settings" className="underline">
              Settings
            </Link>
            .
          </p>
        </div>
      </div>
    );
  }

  const views = MODULE_VIEWS[module] ?? [];
  const loaded = await Promise.all(views.map((v) => loadView(supabase, user.id, v)));
  const totalRows = loaded.reduce((s, l) => s + l.rows.length, 0);
  const withData = loaded.filter((l) => l.rows.length > 0).length;

  return (
    <div className="space-y-6">
      <PageHero
        eyebrow="Module"
        title={def.label}
        subtitle={def.blurb}
        stats={
          views.length > 0
            ? [
                { label: "Records", value: String(totalRows), sub: "shown below" },
                { label: "Tables", value: `${withData} of ${views.length}`, sub: "with data" },
                { label: "Currency", value: currency, sub: "used for amounts" },
              ]
            : undefined
        }
      />

      {views.length > 0 ? <SectionLabel>Records</SectionLabel> : null}

      {loaded.map(({ view, rows, error }) => (
        <section key={view.table} className="card-metric p-4 sm:p-5">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">{view.label}</h2>
            <span className="text-xs muted">
              {error
                ? "could not load"
                : rows.length === 0
                  ? "nothing yet"
                  : `${rows.length}${rows.length === (view.limit ?? 10) ? "+" : ""} shown`}
            </span>
          </div>

          {error ? (
            <p className="text-sm text-[var(--warn)]">
              This table could not be read ({error.message}). Nothing is hidden - the query failed.
            </p>
          ) : rows.length === 0 ? (
            <p className="text-sm muted">No records yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[32rem] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left">
                    {view.columns.map((c) => (
                      <th
                        key={c.key}
                        scope="col"
                        className="py-2 pr-4 text-xs font-medium uppercase tracking-wide muted"
                      >
                        {c.label}
                      </th>
                    ))}
                    <th scope="col" className="py-2 text-right text-xs font-medium uppercase tracking-wide muted">
                      <span className="sr-only">Remove</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => (
                    <tr
                      key={String(row.id ?? i)}
                      className="border-b border-[var(--border)]/60 last:border-b-0 hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                    >
                      {view.columns.map((c) => (
                        <td key={c.key} className="py-2.5 pr-4 align-top tabular-nums">
                          {formatCell(row[c.key], c.format, currency)}
                        </td>
                      ))}
                      <td className="py-2.5 text-right align-top">
                        <DeleteRecordButton
                          table={view.table}
                          id={String(row.id ?? "")}
                          name={String(row[view.columns[0]?.key] ?? view.label)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {view.fields ? (
            <details className="mt-3 border-t border-[var(--border)] pt-3">
              <summary className="flex min-h-[44px] cursor-pointer list-none items-center text-sm font-medium underline underline-offset-4">
                Add {view.label.toLowerCase()}
              </summary>
              <RecordForm table={view.table} label={view.label} fields={view.fields} />
            </details>
          ) : null}
        </section>
      ))}

      {views.length === 0 ? (
        <section className="card p-5">
          <h2 className="text-sm font-semibold">Nothing to show yet</h2>
          <p className="mt-1 text-sm muted">
            This module has no screens yet. Its tables exist and are private to your account, and
            nothing in it is ever filled with sample data.
          </p>
        </section>
      ) : null}

      <section className="card-insight p-5">
        <h2 className="text-sm font-semibold">How this module is stored</h2>
        <p className="mt-1 text-sm muted">
          {totalRows === 0
            ? "No rows yet. Every figure in LIFE OS is calculated from rows you enter, so an empty module shows nothing rather than a placeholder number."
            : `${totalRows} row${totalRows === 1 ? "" : "s"} shown from ${views.length} table${views.length === 1 ? "" : "s"}. Every row is private to your account and enforced by the database.`}
        </p>
        <p className="mt-2 text-xs muted">
          Tables: <code className="text-xs">{def.tables.join(", ")}</code>
        </p>
        <Link
          href="/today"
          className="mt-3 inline-flex min-h-[44px] items-center text-sm underline underline-offset-4"
        >
          Back to Today
        </Link>
      </section>
    </div>
  );
}
