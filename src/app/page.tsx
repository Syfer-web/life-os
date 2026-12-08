import Link from "next/link";
import type { Metadata } from "next";
import {
  Activity,
  Briefcase,
  Home,
  Plane,
  Sparkles,
  Target,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { MODULES } from "@/lib/modules";

export const metadata: Metadata = {
  title: "LIFE OS — your whole life, one quiet dashboard",
  description:
    "Finance, family, fitness, career, home, travel and goals in one private account. Every figure is calculated from what you enter, nothing else.",
  openGraph: {
    title: "LIFE OS — your whole life, one quiet dashboard",
    description:
      "Finance, family, fitness, career, home, travel and goals in one private account. Every figure is calculated from what you enter, nothing else.",
    type: "website",
  },
};

const ICONS: Record<string, LucideIcon> = {
  Wallet,
  Users,
  Activity,
  Briefcase,
  Home,
  Plane,
  Target,
  Sparkles,
};

const STEPS = [
  {
    n: "01",
    title: "Log the day in seconds",
    body: "Weight, food, steps, water, sleep, a workout and the two or three things that have to happen. Each one is a small form on the same screen.",
  },
  {
    n: "02",
    title: "Every figure comes from your entries",
    body: "Net worth, calories, protein, progress to a goal and what is due this week are calculated from the rows you entered. Nothing is invented to fill a gap.",
  },
  {
    n: "03",
    title: "One account, eight modules",
    body: "The same sign-in, the same private database and the same dashboard carry across every area of life, so a goal in one module sits next to a bill in another.",
  },
];

const PRIVACY = [
  {
    title: "No advertising, no tracking",
    body: "No third-party analytics, no ad pixels, nothing sold or shared. The only person who can read your life is you.",
  },
  {
    title: "Your entries are yours alone",
    body: "Every record belongs to the account that created it, and the database enforces that rather than the page. A query cannot return someone else's data even if the code asked for it.",
  },
  {
    title: "Files stay private",
    body: "Progress photos and documents sit in private storage with owner-only paths. Nothing is served from a public address.",
  },
  {
    title: "Export everything, delete everything",
    body: "Download all of it as JSON whenever you want. Deleting the account removes the account and every row in it, permanently.",
  },
];

const PREVIEW = [
  { label: "Weight", value: "95.8 kg", note: "0.2 kg down on your previous entry" },
  { label: "Calories", value: "1,008 / 2,000 kcal", note: "992 kcal remaining" },
  { label: "Protein", value: "91 / 160 g", note: "69 g to go" },
  { label: "Steps", value: "7,300 / 6,000", note: "target reached" },
  { label: "Water", value: "1.75 / 2.5 L", note: "750 ml to go" },
  { label: "Sleep", value: "7h 45m", note: "23:10 to 06:55 · target 8h" },
];

export default function LandingPage() {
  const modules = MODULES.filter((m) => m.key !== "today");

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <p className="text-base font-semibold tracking-tight">LIFE OS</p>
          <nav className="flex items-center gap-1 sm:gap-4">
            <a href="#modules" className="hidden min-h-[44px] items-center px-2 text-sm muted sm:inline-flex">
              Modules
            </a>
            <a href="#privacy" className="hidden min-h-[44px] items-center px-2 text-sm muted sm:inline-flex">
              Privacy
            </a>
            <Link
              href="/login"
              className="inline-flex min-h-[44px] items-center rounded-lg border border-[var(--border)] px-4 text-sm font-medium transition hover:bg-black/5 dark:hover:bg-white/5"
            >
              Sign in
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-5xl px-4 pt-12 pb-16 sm:px-6 sm:pt-20">
        <div className="max-w-2xl">
          <p className="text-xs font-medium uppercase tracking-[0.18em] muted">
            Personal life management
          </p>
          <h1 className="mt-4 text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">
            Your whole life, one quiet dashboard.
          </h1>
          <p className="mt-5 text-lg leading-relaxed muted">
            LIFE OS keeps every area of your life in one private account and shows you the parts
            that matter today.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/login"
              className="inline-flex min-h-[48px] items-center rounded-lg bg-[var(--navy)] px-6 text-sm font-medium text-white transition hover:opacity-90 dark:bg-white dark:text-[var(--navy)]"
            >
              Sign in to your dashboard
            </Link>
            <a
              href="#modules"
              className="inline-flex min-h-[48px] items-center gap-1 rounded-lg border border-[var(--border)] px-5 text-sm font-medium transition hover:bg-black/5 dark:hover:bg-white/5"
            >
              See what it covers
              <span aria-hidden>↓</span>
            </a>
          </div>
          <p className="mt-4 text-xs muted">
            This instance is private. Accounts are created by its owner, so there is no public
            sign-up.
          </p>
        </div>

        {/* The product, not a description of it */}
        <div className="mt-12 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border)] px-4 py-3 sm:px-6">
            <div>
              <p className="text-sm font-semibold">Today</p>
              <p className="text-xs muted">Monday, 7 December</p>
            </div>
            <p className="text-xs muted">Illustrative preview — the dashboard only shows your own entries.</p>
          </div>
          <div className="grid gap-px bg-[var(--border)] sm:grid-cols-2 lg:grid-cols-3">
            {PREVIEW.map((c) => (
              <div key={c.label} className="bg-[var(--surface)] p-4">
                <p className="text-xs muted">{c.label}</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">{c.value}</p>
                <p className="mt-0.5 text-xs muted">{c.note}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Modules */}
      <section id="modules" className="border-t border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Eight modules, one account
          </h2>
          <p className="mt-3 max-w-2xl text-base leading-relaxed muted">
            Every module owns its own records and feeds the same dashboard. The data behind all
            eight is live and private to you; the screens are being filled in module by module,
            starting with the daily loop.
          </p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {modules.map((m) => {
              const Icon = ICONS[m.icon] ?? Target;
              return (
                <div key={m.key} className="rounded-xl border border-[var(--border)] p-4">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--bg)] text-[var(--muted)]">
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  <p className="mt-3 text-sm font-semibold">{m.label}</p>
                  <p className="mt-1.5 text-sm leading-relaxed muted">{m.blurb}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="border-t border-[var(--border)]">
        <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">How it works</h2>
          <div className="mt-10 grid gap-8 sm:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.n}>
                <p className="text-sm font-semibold tabular-nums text-[var(--good)]">{s.n}</p>
                <h3 className="mt-2 text-base font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed muted">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Privacy */}
      <section id="privacy" className="bg-[var(--navy)] text-[var(--navy-ink)]">
        <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Private by construction
          </h2>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-300">
            This is the most personal data most people will ever put in one place, so the
            protections are enforced by the database rather than promised by the interface.
          </p>
          <div className="mt-10 grid gap-8 sm:grid-cols-2">
            {PRIVACY.map((p) => (
              <div key={p.title}>
                <h3 className="text-base font-semibold text-white">{p.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">{p.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-[var(--border)]">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-8 text-xs muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>LIFE OS — a private personal life dashboard.</p>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="underline">
              Privacy policy
            </Link>
            <a href="#privacy" className="underline">
              How your data is handled
            </a>
            <Link href="/login" className="underline">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
