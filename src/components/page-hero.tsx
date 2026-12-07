import type { ReactNode } from "react";

export type HeroStat = {
  label: string;
  value: string;
  sub?: string;
};

/**
 * The page header every signed-in screen opens with.
 *
 * One component, so the dashboard, the modules and Settings all begin the
 * same way: a dark band with the context, the title, and the few numbers that
 * matter before any detail.
 */
export function PageHero({
  eyebrow,
  title,
  subtitle,
  stats,
  children,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  stats?: HeroStat[];
  children?: ReactNode;
}) {
  return (
    <header className="rounded-2xl bg-[var(--navy)] p-5 text-[var(--navy-ink)] sm:p-7">
      {eyebrow ? (
        <p className="text-xs uppercase tracking-[0.18em] text-slate-400">{eyebrow}</p>
      ) : null}
      <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
      {subtitle ? (
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">{subtitle}</p>
      ) : null}
      {stats && stats.length > 0 ? (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((s) => (
            <div
              key={s.label}
              className="rounded-xl border border-white/10 bg-white/[0.08] p-3"
            >
              <p className="text-xs uppercase tracking-wide text-slate-400">{s.label}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-white sm:text-3xl">
                {s.value}
              </p>
              {s.sub ? <p className="mt-0.5 text-xs text-slate-300">{s.sub}</p> : null}
            </div>
          ))}
        </div>
      ) : null}
      {children}
    </header>
  );
}

/** The small uppercase heading that separates groups of cards. */
export function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-xs font-semibold uppercase tracking-[0.18em] muted">{children}</h2>
  );
}
