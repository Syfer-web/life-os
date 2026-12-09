import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { searchRecords } from "@/lib/search";
import { PageHero } from "@/components/page-hero";

export const dynamic = "force-dynamic";

/**
 * Search.
 *
 * A static route, so it beats the generic [module] page. A plain GET form
 * means the result page can be bookmarked and shared with yourself later.
 */
export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { q } = await searchParams;
  const query = (q ?? "").trim();
  const hits = query.length >= 2 ? await searchRecords(supabase, user.id, query) : [];

  const byModule = new Map<string, typeof hits>();
  for (const hit of hits) {
    const list = byModule.get(hit.moduleLabel) ?? [];
    list.push(hit);
    byModule.set(hit.moduleLabel, list);
  }

  return (
    <div className="space-y-6">
      <PageHero
        eyebrow="Search"
        title="Find anything"
        subtitle="Every module is searched at once: accounts, bills, people, events, jobs, trips, goals and the rest."
      />

      <section className="card-metric p-4 sm:p-5">
        <form action="/search" method="get" className="flex flex-wrap gap-2">
          <input
            name="q"
            defaultValue={query}
            aria-label="Search your data"
            placeholder="Try a name, a merchant, a place or a bill"
            className="min-h-[48px] w-full flex-1 rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-base"
          />
          <button
            type="submit"
            className="min-h-[48px] shrink-0 rounded-lg bg-[var(--navy)] px-5 py-2 text-sm font-medium text-white transition hover:opacity-90 dark:bg-white dark:text-[var(--navy)]"
          >
            Search
          </button>
        </form>
      </section>

      {query.length >= 2 && hits.length === 0 ? (
        <section className="card-insight p-5">
          <p className="text-sm muted">
            Nothing matched “{query}”. Search looks at the words you typed into your records, so a
            different spelling may find it.
          </p>
        </section>
      ) : null}

      {[...byModule.entries()].map(([moduleLabel, rows]) => (
        <section key={moduleLabel} className="card p-4 sm:p-5">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">{moduleLabel}</h2>
            <span className="text-xs muted">{rows.length} found</span>
          </div>
          <ul className="space-y-3">
            {rows.map((hit) => (
              <li key={`${hit.table}-${hit.id}`} className="border-b border-[var(--border)]/60 pb-3 last:border-b-0 last:pb-0">
                <p className="text-xs muted">{hit.viewLabel}</p>
                <p className="mt-0.5 text-sm">
                  {hit.cells.map((c) => `${c.label}: ${c.value}`).join(" · ")}
                </p>
                <Link
                  href={`/${hit.moduleKey}`}
                  className="mt-1 inline-flex min-h-[44px] items-center text-xs underline underline-offset-4"
                >
                  Open {moduleLabel}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
