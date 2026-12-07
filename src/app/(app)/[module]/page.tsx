import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { MODULE_BY_KEY, isModuleKey } from "@/lib/modules";

export const dynamic = "force-dynamic";

/**
 * Module shell.
 *
 * Every module route exists from day one and reads its own tables, so the
 * architecture is real rather than planned. A module that has no rows yet
 * says so and names the tables it will fill, instead of showing numbers
 * that were never entered.
 */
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

  const { data: setting } = await supabase
    .from("module_settings")
    .select("enabled")
    .eq("user_id", user.id)
    .eq("module_key", module)
    .maybeSingle();

  if (setting && setting.enabled === false) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">{def.label}</h1>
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

  // Count what exists, per table, so the page reflects reality.
  const counts = await Promise.all(
    def.tables.map(async (table) => {
      const { count } = await supabase
        .from(table)
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id);
      return { table, count: count ?? 0 };
    }),
  );
  const totalRows = counts.reduce((s, c) => s + c.count, 0);

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{def.label}</h1>
        <p className="text-sm muted">{def.blurb}</p>
      </header>

      <section className="card p-6">
        <h2 className="text-sm font-medium">
          {totalRows === 0 ? "Nothing recorded yet" : `${totalRows} record(s) stored`}
        </h2>
        <p className="mt-1 text-sm muted">
          {totalRows === 0
            ? "This module has no data. Its tables are live and private to your account, and the screens that fill them are the next build step."
            : "These are the rows this module currently holds."}
        </p>

        <ul className="mt-4 divide-y divide-[var(--border)] text-sm">
          {counts.map((c) => (
            <li key={c.table} className="flex items-center justify-between py-2">
              <code className="text-xs muted">{c.table}</code>
              <span className="tabular-nums">{c.count}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card p-6">
        <h2 className="text-sm font-medium">What this module will do</h2>
        <p className="mt-1 text-sm muted">
          Built on the same account, the same row-level security and the same dashboard. Every
          figure it shows will be calculated from the rows you enter, never from sample data.
        </p>
        <Link href="/" className="mt-3 inline-block text-sm underline">
          Back to Today
        </Link>
      </section>
    </div>
  );
}
