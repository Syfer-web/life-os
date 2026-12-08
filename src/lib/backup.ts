import { createClient as createAdminClient } from "@supabase/supabase-js";
import { PERSONAL_TABLES, ownerColumn } from "@/lib/tables";

const BUCKET = "backups";
const KEEP = 14;

function admin() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export type BackupFile = { path: string; createdAt: string; size: number };

/**
 * Write one JSON backup per account and prune old ones.
 *
 * The free database plan has no point-in-time recovery, so this is the safety
 * net: every night, every row a person owns is written to private storage
 * where it survives a dropped table, a bad migration or a deleted project.
 */
export async function runBackup(): Promise<{
  written: Array<{ user: string; path: string; tables: number; failed: string[] }>;
  pruned: number;
}> {
  const client = admin();
  const { data: users, error: usersError } = await client.auth.admin.listUsers({ perPage: 1000 });
  if (usersError) throw new Error(usersError.message);

  const stamp = new Date().toISOString().slice(0, 10);
  const written: Array<{ user: string; path: string; tables: number; failed: string[] }> = [];
  let pruned = 0;

  for (const user of users.users) {
    const payload: Record<string, unknown> = {
      backupOf: user.id,
      email: user.email,
      takenAt: new Date().toISOString(),
      tables: PERSONAL_TABLES.length,
    };
    const failed: string[] = [];

    for (const table of PERSONAL_TABLES) {
      const { data, error } = await client
        .from(table)
        .select("*")
        .eq(ownerColumn(table), user.id);
      if (error) {
        failed.push(table);
        continue;
      }
      payload[table] = data ?? [];
    }
    payload.failedTables = failed;

    const path = `${user.id}/${stamp}.json`;
    const body = JSON.stringify(payload, null, 2);
    const { error: uploadError } = await client.storage
      .from(BUCKET)
      .upload(path, body, { contentType: "application/json", upsert: true });
    if (uploadError) throw new Error(`${path}: ${uploadError.message}`);
    written.push({ user: user.id, path, tables: PERSONAL_TABLES.length, failed });

    // Keep the last fortnight; anything older is noise.
    const { data: files } = await client.storage.from(BUCKET).list(user.id, { limit: 100 });
    const old = (files ?? [])
      .filter((f) => f.name < `${stamp}.json` && f.name.endsWith(".json"))
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, Math.max(0, (files ?? []).length - KEEP));
    if (old.length > 0) {
      const { error: removeError } = await client.storage
        .from(BUCKET)
        .remove(old.map((f) => `${user.id}/${f.name}`));
      if (!removeError) pruned += old.length;
    }
  }

  return { written, pruned };
}

/** The most recent backups for one account, newest first. */
export async function listBackups(userId: string): Promise<BackupFile[]> {
  const client = admin();
  const { data, error } = await client.storage.from(BUCKET).list(userId, { limit: 100 });
  if (error) throw new Error(error.message);
  return (data ?? [])
    .filter((f) => f.name.endsWith(".json"))
    .map((f) => ({
      path: `${userId}/${f.name}`,
      createdAt: f.created_at ?? f.name.replace(".json", ""),
      size: f.metadata?.size ?? 0,
    }))
    .sort((a, b) => b.path.localeCompare(a.path));
}

/** A short-lived download link for one backup file. */
export async function signedUrl(path: string, seconds = 300): Promise<string | null> {
  const client = admin();
  const { data, error } = await client.storage.from(BUCKET).createSignedUrl(path, seconds);
  if (error) return null;
  return data?.signedUrl ?? null;
}
