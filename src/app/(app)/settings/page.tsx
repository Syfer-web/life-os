import { redirect } from "next/navigation";
import { ModuleToggles, ProfileForm } from "@/components/forms";
import { DeleteAccount } from "@/components/delete-account";
import { createClient } from "@/lib/supabase/server";
import type { ModuleKey } from "@/lib/modules";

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

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm muted">
          Signed in as {user.email}. Everything here is private to this account.
        </p>
      </header>

      <section className="card p-5">
        <h2 className="mb-1 text-sm font-medium">Profile and targets</h2>
        <p className="mb-4 text-xs muted">
          Targets are estimates. Recalibrate them from your real weight trend, not from a formula.
        </p>
        <ProfileForm profile={(profile ?? {}) as Record<string, unknown>} />
      </section>

      <section className="card p-5">
        <h2 className="mb-1 text-sm font-medium">Modules</h2>
        <p className="mb-2 text-xs muted">
          Switch a module off to hide it from the dashboard and navigation. Its data is kept.
        </p>
        <ModuleToggles enabled={(modules ?? []).map((m) => m.module_key as ModuleKey)} />
      </section>

      <section className="card p-5">
        <h2 className="mb-1 text-sm font-medium">Your data</h2>
        <p className="mb-3 text-xs muted">
          Export everything as JSON, or delete the account and every row in it. Deletion is
          permanent and cannot be undone.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {/* A download endpoint, not a page: next/link would prefetch it and
              navigate instead of saving the file, so a plain anchor is right.
              The download attribute is what tells the router to leave it be. */}
          <a
            href="/api/export"
            download
            className="inline-flex min-h-[44px] items-center rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-medium"
          >
            Export all data
          </a>
          <DeleteAccount />
        </div>
      </section>
    </div>
  );
}
