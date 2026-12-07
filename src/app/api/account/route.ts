import { createClient as createAdminClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const BUCKETS = ["progress-photos", "documents"];

/**
 * Permanent account deletion.
 *
 * The service-role key is used here and nowhere else: deleting an auth user
 * is an admin operation, and deleting that user cascades to every row in
 * every module. The caller must be signed in as that user AND type DELETE, so
 * a stray request or a stolen session cannot wipe the account silently.
 *
 * Deleting the auth user does not remove files, so the person's own folder in
 * each private bucket is emptied first. If that fails the account is still
 * deleted - leaving it in place would be worse - and the response says which
 * files could not be removed.
 */
export async function DELETE(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  if (body?.confirm !== "DELETE") {
    return NextResponse.json(
      { error: "Type DELETE to confirm you want to remove everything." },
      { status: 400 },
    );
  }

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    return NextResponse.json(
      { error: "Account deletion is not configured on the server." },
      { status: 503 },
    );
  }

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    serviceRoleKey,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  /**
   * Remove every object under a prefix, including nested folders.
   * `storage.list` only returns one level, so this walks down.
   */
  const removePrefix = async (bucket: string, prefix: string, depth = 0): Promise<string | null> => {
    if (depth > 5) return null;
    const { data, error } = await admin.storage.from(bucket).list(prefix, { limit: 1000 });
    if (error) return error.message;
    if (!data || data.length === 0) return null;

    const files = data.filter((o) => o.id !== null).map((o) => `${prefix}/${o.name}`);
    const folders = data.filter((o) => o.id === null).map((o) => o.name);

    if (files.length > 0) {
      const { error: removeError } = await admin.storage.from(bucket).remove(files);
      if (removeError) return removeError.message;
    }
    for (const folder of folders) {
      const nested = await removePrefix(bucket, `${prefix}/${folder}`, depth + 1);
      if (nested) return nested;
    }
    return null;
  };

  const filesNotRemoved: string[] = [];
  for (const bucket of BUCKETS) {
    const failure = await removePrefix(bucket, user.id);
    if (failure) filesNotRemoved.push(`${bucket}: ${failure}`);
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await supabase.auth.signOut();
  return NextResponse.json({ ok: true, filesNotRemoved });
}
