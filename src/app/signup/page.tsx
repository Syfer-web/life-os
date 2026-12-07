"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const supabase = createClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: name } },
    });
    setPending(false);

    if (error) {
      setError(error.message);
      return;
    }
    if (data.session) {
      router.push("/today");
      router.refresh();
      return;
    }
    // Email confirmation is on: the account exists but is not usable yet.
    setCheckEmail(true);
  }

  return (
    <div className="flex min-h-dvh items-center justify-center px-4">
      <div className="card w-full max-w-sm p-6">
        <h1 className="text-lg font-semibold tracking-tight">Create your LIFE OS</h1>
        <p className="mt-1 mb-6 text-sm muted">
          One account for every module. Your data is private to you.
        </p>

        {checkEmail ? (
          <div className="space-y-3 text-sm">
            <p>
              Check <span className="font-medium">{email}</span> for a confirmation link, then sign
              in.
            </p>
            <Link href="/login" className="underline">
              Go to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <label className="block text-xs muted">
              Name
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full min-h-[44px] rounded-lg border border-[var(--border)] bg-transparent px-3 py-2.5 text-base"
              />
            </label>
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
              Password (8 characters or more)
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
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
              {pending ? "Creating" : "Create account"}
            </button>
            <p className="text-center text-xs muted">
              Already have an account?{" "}
              <Link href="/login" className="underline">
                Sign in
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
