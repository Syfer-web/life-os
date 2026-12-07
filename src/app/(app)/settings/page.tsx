import { redirect } from "next/navigation";
import { ModuleToggles, ProfileForm } from "@/components/forms";
import { DeleteAccount } from "@/components/delete-account";
import { PageHero, SectionLabel } from "@/components/page-hero";
import { createClient } from "@/lib/supabase/server";
import { MODULES, type ModuleKey } from "@/lib/modules";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: profile }, { data: modules }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("module_settings")
      .select("module_key")
      .eq("user_id", user.id)
      .eq("enabled", true),
  ]);

  const enabled = (modules ?? []).map((m) => m.module_key as ModuleKey);
  const switchable = MODULES.filter((m) => m.key !== "today").length;
  // Today has a row in module_settings but is not switchable, so it must not
  // be counted here or the tile reads "9 of 8".
  const enabledSwitchable = enabled.filter((k) => k !== "today").length;
  const p = (profile ?? {}) as Record<string, unknown>;
  const targetsSet = ["calorie_target", "protein_target_g", "water_target_ml", "step_target", "sleep_target_hours"].filter(
    (k) => p[k] !== null && p[k] !== undefined,
  ).length;

  return (
    <div className="space-y-6">
      <PageHero
        eyebrow="Account"
        title="Settings"
        subtitle={`Signed in as ${user.email}. Everything here is private to this account.`}
        stats={[
          {
            label: "Modules on",
            value: `${enabledSwitchable} of ${switchable}`,
            sub: "hidden modules keep their data",
          },
          {
            label: "Targets set",
            value: `${targetsSet} of 5`,
            sub: "calories, protein, water, steps, sleep",
          },
          { label: "Time zone", value: String(p.timezone ?? "Europe/London"), sub: "used for dates and times" },
          { label: "Currency", value: String(p.currency ?? "GBP"), sub: "used for amounts" },
        ]}
      />

      <SectionLabel>Profile and targets</SectionLabel>
      <section className="card-metric p-5">
        <p className="mb-4 text-xs muted">
          Targets are estimates. Recalibrate them from your real weight trend, not from a formula.
        </p>
        <ProfileForm profile={p} />
      </section>

      <SectionLabel>Modules</SectionLabel>
      <section className="card p-5">
        <p className="mb-2 text-xs muted">
          Switch a module off to hide it from the dashboard and navigation. Its data is kept.
        </p>
        <ModuleToggles enabled={enabled} />
      </section>

      <SectionLabel>Your data</SectionLabel>
      <section className="card-insight p-5">
        <p className="mb-3 text-sm muted">
          Export everything as JSON, or delete the account and every row in it, including uploaded
          files. Deletion is permanent and cannot be undone.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {/* A download endpoint, not a page: next/link would prefetch it and
              navigate instead of saving the file, so a plain anchor is right.
              The download attribute is what tells the router to leave it be. */}
          <a
            href="/api/export"
            download
            className="inline-flex min-h-[44px] items-center rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-medium transition hover:bg-black/5 dark:hover:bg-white/5"
          >
            Export all data
          </a>
          <DeleteAccount />
        </div>
      </section>
    </div>
  );
}
