import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";
import type { ModuleKey } from "@/lib/modules";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const [{ data: profile }, { data: modules }] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
    supabase
      .from("module_settings")
      .select("module_key")
      .eq("user_id", user.id)
      .eq("enabled", true),
  ]);

  return (
    <AppShell
      displayName={(profile?.display_name as string) ?? null}
      email={user.email ?? null}
      enabledModules={(modules ?? []).map((m) => m.module_key as ModuleKey)}
    >
      {children}
    </AppShell>
  );
}
