import { redirect } from "next/navigation";
import { ModuleToggles, ProfileForm } from "@/components/forms";
import { DeleteAccount } from "@/components/delete-account";
import { ChangePassword } from "@/components/change-password";
import { RestoreBackup } from "@/components/restore-backup";
import { PageHero, SectionLabel } from "@/components/page-hero";
import { createClient } from "@/lib/supabase/server";
import { MODULES, type ModuleKey } from "@/lib/modules";
import { listBackups, signedUrl } from "@/lib/backup";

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

  // Backups are listed with the service role because the bucket has no browser
  // policies at all; only this server component can see them.
  let latestBackup: { createdAt: string; url: string | null; count: number } | null = null;
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const files = await listBackups(user.id);
      if (files.length > 0) {
        latestBackup = {
          createdAt: files[0].createdAt,
          url: await signedUrl(files[0].path),
          count: files.length,
        };
      }
    } catch {
      // A missing bucket or a storage outage must not take Settings down.
      latestBackup = null;
    }
  }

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

      <SectionLabel>Password</SectionLabel>
      <section className="card p-5">
        <p className="mb-3 text-sm muted">
          This app has no forgotten-password email, so keep the password somewhere you can reach it.
          Changing it here keeps you signed in on this device.
        </p>
        <ChangePassword email={user.email ?? ""} />
      </section>

      <SectionLabel>Modules</SectionLabel>
      <section className="card p-5">
        <p className="mb-2 text-xs muted">
          Switch a module off to hide it from the dashboard and navigation. Its data is kept.
        </p>
        <ModuleToggles enabled={enabled} />
      </section>

      <SectionLabel>Backups</SectionLabel>
      <section className="card p-5">
        <p className="mb-3 text-sm muted">
          Every night at 03:00 a copy of every row in your account is written to private storage,
          and the last two weeks are kept. The database plan has no point-in-time recovery, so
          this is what you would restore from.
        </p>
        {latestBackup ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm">
              Latest backup <span className="font-medium">{latestBackup.createdAt.slice(0, 10)}</span>
              {latestBackup.count > 1 ? ` · ${latestBackup.count} kept` : ""}
            </p>
            {latestBackup.url ? (
              <a
                href={latestBackup.url}
                download
                className="inline-flex min-h-[44px] items-center rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-medium transition hover:bg-black/5 dark:hover:bg-white/5"
              >
                Download latest backup
              </a>
            ) : null}
          </div>
        ) : (
          <p className="text-sm muted">
            No backup has been taken yet. The first one runs tonight at 03:00.
          </p>
        )}
        <div className="mt-4 border-t border-[var(--border)] pt-4">
          <RestoreBackup />
          <p className="mt-2 text-xs muted">
            Restoring merges the file into your account by record id. Nothing is deleted, and rows
            that are already there are overwritten with the copy from the backup.
          </p>
        </div>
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
