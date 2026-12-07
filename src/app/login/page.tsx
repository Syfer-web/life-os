"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Only ever return to a path inside this app. `next` comes from the query
 * string, so without this check `?next=//evil.example` would send the person
 * off-site straight after signing in.
 */
function safeNext(next: string | null): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return "/today";
  return next;
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setPending(false);
    if (error) {
      setError(error.message);
      return;
    }
    router.push(safeNext(params.get("next")));
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <label className="block text-xs muted">
        Email
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mt-1 w-full min-h-[44px] rounded-lg border border-[var(--border)] bg-transparent px-3 py-2.5 text-base"
        />
      </label>
      <label className="block text-xs muted">
        Password
        <input
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mt-1 w-full min-h-[44px] rounded-lg border border-[var(--border)] bg-transparent px-3 py-2.5 text-base"
        />
      </label>
      {error ? <p className="text-sm text-[var(--warn)]">{error}</p> : null}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-[var(--navy)] px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-[var(--navy)]"
      >
        {pending ? "Signing in" : "Sign in"}
      </button>
      <p className="text-center text-xs muted">
        No account yet?{" "}
        <Link href="/signup" className="underline">
          Create one
        </Link>
      </p>
      <p className="text-center text-xs muted">
        <Link href="/" className="underline">
          What is LIFE OS?
        </Link>
      </p>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center px-4">
      <div className="card w-full max-w-sm p-6">
        <h1 className="text-lg font-semibold tracking-tight">LIFE OS</h1>
        <p className="mt-1 mb-6 text-sm muted">Sign in to your life dashboard.</p>
        <Suspense fallback={<p className="text-sm muted">Loading…</p>}>
          <LoginForm />
        </Suspense>
      </div>
    </div>
  );
}
