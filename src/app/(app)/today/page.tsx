import Link from "next/link";
import { redirect } from "next/navigation";
import {
  FoodForm,
  SleepForm,
  StepsForm,
  TaskForm,
  TaskList,
  WaterButtons,
  WeightForm,
  WorkoutForm,
} from "@/components/forms";
import { getTodayData } from "@/lib/dashboard";
import { dateTimeIn, longDateIn, money } from "@/lib/date";
import { plural, shortTime } from "@/lib/health";
import { InstallHint } from "@/components/install-hint";
import { AiFoodPrompt } from "@/components/ai-food-prompt";
import { PageHero, SectionLabel } from "@/components/page-hero";
import type { ModuleKey } from "@/lib/modules";

export const dynamic = "force-dynamic";

/** The meal names the food diary uses, in the wording the owner sees. */
const MEAL_LABEL: Record<string, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  afternoon_snack: "Afternoon snack",
  dinner: "Dinner",
  snack: "Snack",
};

/**
 * Three card roles, so the page is not a wall of identical boxes: a metric
 * card carries a number the owner acts on, an insight panel sits behind the
 * cards as background, and the default is a plain utility card.
 */
function Card({
  title,
  children,
  action,
  variant = "default",
}: {
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  variant?: "default" | "metric" | "insight";
}) {
  const surface =
    variant === "metric" ? "card-metric" : variant === "insight" ? "card-insight" : "card";
  return (
    <section className={`${surface} p-4`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}



function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm muted">{children}</p>;
}

/**
 * The one affordance for "there is more in the module". It used to be a faint
 * grey "Open" that looked disabled and was too small to hit with a thumb.
 */
/**
 * Weight trend, drawn as plain SVG.
 *
 * A charting library would add a few hundred kilobytes to every phone that
 * opens the dashboard for one line, so this is a polyline and two labels.
 */
function WeightTrend({ points }: { points: Array<{ on: string; kg: number }> }) {
  if (points.length < 2) return null;
  const width = 240;
  const height = 44;
  const kg = points.map((p) => p.kg);
  const min = Math.min(...kg);
  const max = Math.max(...kg);
  const span = max - min || 1;
  const x = (i: number) => (i / (points.length - 1)) * width;
  const y = (v: number) => height - ((v - min) / span) * (height - 8) - 4;
  const line = points.map((p, i) => `${x(i).toFixed(1)},${y(p.kg).toFixed(1)}`).join(" ");
  const last = points[points.length - 1];

  return (
    <div className="mt-3">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-11 w-full overflow-visible"
        role="img"
        aria-label={`Weight over the last ${points.length} entries, from ${points[0].kg} kg to ${last.kg} kg`}
      >
        <polyline
          points={line}
          fill="none"
          stroke="var(--good)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={x(points.length - 1)} cy={y(last.kg)} r="3" fill="var(--good)" />
      </svg>
      <p className="mt-1 flex justify-between text-xs muted">
        <span>{points[0].on}</span>
        <span>
          {min.toFixed(1)} to {max.toFixed(1)} kg
        </span>
        <span>{last.on}</span>
      </p>
    </div>
  );
}

function OpenLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-[44px] items-center gap-1 px-1 text-xs font-medium text-[var(--ink)] underline underline-offset-4"
    >
      Open
      <span aria-hidden>→</span>
    </Link>
  );
}

function Ring({ pct, label }: { pct: number; label: string }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <svg
      viewBox="0 0 64 64"
      className="h-16 w-16 shrink-0"
      role="img"
      aria-label={`${label}: ${Math.round(clamped)} percent`}
    >
      <circle cx="32" cy="32" r={r} fill="none" stroke="var(--track)" strokeWidth="6" />
      <circle
        cx="32"
        cy="32"
        r={r}
        fill="none"
        stroke="var(--good)"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={`${(c * clamped) / 100} ${c}`}
        transform="rotate(-90 32 32)"
      />
      <text
        x="32"
        y="36"
        textAnchor="middle"
        className="fill-[var(--ink)] text-[13px] font-medium"
      >
        {Math.round(clamped)}%
      </text>
    </svg>
  );
}

export default async function TodayPage() {
  const d = await getTodayData();
  if (!d) redirect("/login");

  const habits = [
    { label: "Logged morning weight", done: d.weight.latestOn === d.today },
    {
      label: "Calories within 10% of target",
      done:
        d.nutrition.kcal > 0 &&
        Math.abs(d.nutrition.kcal - d.nutrition.kcalTarget) <= d.nutrition.kcalTarget * 0.1,
    },
    {
      label: "Protein at 90% of target or more",
      done: d.nutrition.proteinG >= d.nutrition.proteinTargetG * 0.9,
    },
    { label: "Workout completed or recovery planned", done: d.workout.completed },
    { label: "Step target reached", done: d.activity.steps >= d.activity.stepTarget },
    { label: "Water target reached", done: d.water.ml >= d.water.targetMl },
    { label: "Last night's sleep logged", done: d.sleep.isLastNight },
  ];
  const doneCount = habits.filter((h) => h.done).length;
  const score = Math.round((doneCount / habits.length) * 100);

  const kcalPct = d.nutrition.kcalTarget
    ? (d.nutrition.kcal / d.nutrition.kcalTarget) * 100
    : 0;
  const proteinPct = d.nutrition.proteinTargetG
    ? (d.nutrition.proteinG / d.nutrition.proteinTargetG) * 100
    : 0;

  // Settings promises that switching a module off hides it from the dashboard.
  const on = (key: ModuleKey) => d.enabledModules.includes(key);

  const attention = d.briefing.filter((l) => l.kind === "attention");
  const done = d.briefing.filter((l) => l.kind === "done");
  const info = d.briefing.filter((l) => l.kind === "info");

  return (
    <div className="space-y-6">
      {d.errors.length > 0 ? (
        <section className="card border-[var(--warn)]/40 p-4" role="alert">
          <h2 className="text-sm font-medium text-[var(--warn)]">
            Some of your data could not be read
          </h2>
          <p className="mt-1 text-sm muted">
            The figures below may be incomplete. This is a fault, not an empty day.
          </p>
          <ul className="mt-2 space-y-1 text-xs muted">
            {d.errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <InstallHint />

      {/* Hero: the day at a glance, before any detail */}
      <PageHero
        eyebrow={longDateIn(d.today, d.timezone)}
        title={`${d.greeting}${d.displayName ? `, ${d.displayName.split(" ")[0]}` : ""}`}
        stats={[
          {
            label: "Weight",
            value: d.weight.latestKg !== null ? `${d.weight.latestKg.toFixed(1)} kg` : "—",
            sub:
              d.weight.remainingKg !== null && d.weight.remainingKg > 0
                ? `${d.weight.remainingKg.toFixed(1)} kg to go`
                : d.weight.targetKg
                  ? "at or below target"
                  : "no target set",
          },
          {
            label: "Calories",
            value: d.nutrition.kcal.toLocaleString("en-GB"),
            sub: d.nutrition.targetsSet
              ? `of ${d.nutrition.kcalTarget.toLocaleString("en-GB")} kcal`
              : "no target set",
          },
          {
            label: "Steps",
            value: d.activity.steps.toLocaleString("en-GB"),
            sub:
              d.activity.stepsRemaining > 0
                ? `${d.activity.stepsRemaining.toLocaleString("en-GB")} to go`
                : "target reached",
          },
          {
            label: "Habits",
            value: `${doneCount} of ${habits.length}`,
            sub: "done today",
          },
        ]}
      />

      {/* Briefing, grouped so the eye finds what needs doing first */}
      <section className="card-insight p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Today</h2>
          <span className="text-xs muted">from your stored data</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {attention.length > 0 ? (
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-[var(--warn)]">
                Needs attention
              </p>
              <ul className="mt-1.5 space-y-1.5 text-sm">
                {attention.map((line, i) => (
                  <li key={`a${i}`} className="flex gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--warn)]" />
                    <span>{line.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {done.length > 0 ? (
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-[var(--good)]">
                Done today
              </p>
              <ul className="mt-1.5 space-y-1.5 text-sm">
                {done.map((line, i) => (
                  <li key={`d${i}`} className="flex gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--good)]" />
                    <span>{line.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
        {info.length > 0 ? (
          <ul className="mt-4 space-y-1.5 border-t border-[var(--border)] pt-3 text-sm muted">
            {info.map((line, i) => (
              <li key={`i${i}`} className="flex gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--border)]" />
                <span>{line.text}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {/* Performance cards */}
      <SectionLabel>Log today</SectionLabel>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card title="Weight" variant="metric">
          {d.weight.hasData && d.weight.latestKg !== null ? (
            <div className="mb-3 flex items-center gap-4">
              {d.weight.progressPct === null ? null : (
                <Ring pct={d.weight.progressPct} label="Progress to target weight" />
              )}
              <div className="text-sm">
                <p className="text-2xl font-semibold tabular-nums">
                  {d.weight.latestKg.toFixed(1)} kg
                </p>
                <p className="muted">
                  {d.weight.previousKg !== null
                    ? `previous ${d.weight.previousKg.toFixed(1)} kg`
                    : "first entry"}
                </p>
                {d.weight.lostKg !== null ? (
                  <p className={d.weight.lostKg >= 0 ? "text-[var(--good)]" : "text-[var(--warn)]"}>
                    {d.weight.lostKg >= 0 ? "−" : "+"}
                    {Math.abs(d.weight.lostKg).toFixed(1)} kg since start
                  </p>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="mb-3">
              <Empty>
                No weight logged yet. Weigh in the morning, after the toilet, before eating or
                drinking, on the same scales.
              </Empty>
            </div>
          )}
          <WeightTrend points={d.weight.trend} />
          <WeightForm today={d.today} latestKg={d.weight.latestKg} />
        </Card>

        <Card title="Calories" variant="metric">
          <div className="flex items-center gap-4">
            <Ring pct={kcalPct} label="Calories against target" />
            <div className="text-sm">
              <p className="text-2xl font-semibold tabular-nums">
                {d.nutrition.kcal.toLocaleString("en-GB")}{" "}
                <span className="text-sm font-normal muted">
                  / {d.nutrition.kcalTarget.toLocaleString("en-GB")} kcal
                </span>
              </p>
              <p className="muted">
                {d.nutrition.targetsSet
                  ? d.nutrition.kcalRemaining >= 0
                    ? `${d.nutrition.kcalRemaining.toLocaleString("en-GB")} kcal remaining`
                    : `${Math.abs(d.nutrition.kcalRemaining).toLocaleString("en-GB")} kcal over`
                  : "No calorie target set — add one in Settings."}
              </p>
              <p className="muted">
                {d.nutrition.carbsG}g carbs · {d.nutrition.fatG}g fat · {d.nutrition.fibreG}g fibre
              </p>
            </div>
          </div>
          {d.foods.length > 0 ? (
            <div className="mt-3">
              <p className="text-xs font-semibold uppercase tracking-wide muted">
                Logged today
              </p>
              <ul className="mt-1.5 space-y-1">
                {d.foods.map((f, i) => (
                  <li
                    key={`${f.name}-${i}`}
                    className="flex items-baseline justify-between gap-2 border-b border-[var(--border)] pb-1 text-sm last:border-0"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{f.name}</span>
                      <span className="text-xs muted">
                        {MEAL_LABEL[f.mealCategory] ?? f.mealCategory}
                        {f.quantity > 0 ? ` · ${f.quantity} ${f.unit}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-right tabular-nums">
                      <span className="block">{f.kcal} kcal</span>
                      <span className="block text-xs muted">{f.proteinG}g protein</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-3 text-sm muted">Nothing logged today.</p>
          )}
          <FoodForm />
          <div className="mt-4 border-t border-[var(--border)] pt-4">
            <AiFoodPrompt />
          </div>
        </Card>

        <Card title="Protein" variant="metric">
          <div className="flex items-center gap-4">
            <Ring pct={proteinPct} label="Protein against target" />
            <div className="text-sm">
              <p className="text-2xl font-semibold tabular-nums">
                {d.nutrition.proteinG}g{" "}
                <span className="text-sm font-normal muted">/ {d.nutrition.proteinTargetG}g</span>
              </p>
              <p className="muted">
                {d.nutrition.targetsSet
                  ? d.nutrition.proteinRemainingG > 0
                    ? `${d.nutrition.proteinRemainingG}g to go`
                    : "target reached"
                  : "No protein target set."}
              </p>
            </div>
          </div>
        </Card>

        <Card title="Steps" variant="metric">
          <p className="text-2xl font-semibold tabular-nums">
            {d.activity.steps.toLocaleString("en-GB")}{" "}
            <span className="text-sm font-normal muted">
              / {d.activity.stepTarget.toLocaleString("en-GB")}
            </span>
          </p>
          <p className="mb-3 text-sm muted">
            {d.activity.stepsRemaining > 0
              ? `${d.activity.stepsRemaining.toLocaleString("en-GB")} to go`
              : "target reached"}
          </p>
          <StepsForm current={d.activity.steps} />
        </Card>

        <Card title="Water" variant="metric">
          <p className="text-2xl font-semibold tabular-nums">
            {(d.water.ml / 1000).toFixed(2)} L{" "}
            <span className="text-sm font-normal muted">/ {(d.water.targetMl / 1000).toFixed(1)} L</span>
          </p>
          <p className="mb-3 text-sm muted">
            {d.water.hasData ? "Quick add" : "Nothing logged yet today."}
          </p>
          <WaterButtons />
        </Card>

        <Card title="Workout">
          {d.workout.hasData ? (
            <div className="text-sm">
              <p className="font-medium">{d.workout.name}</p>
              <p className="muted">
                {d.workout.completed ? "Completed" : "Not completed"}
                {d.workout.durationMin ? ` · ${d.workout.durationMin} min` : ""} ·{" "}
                {d.workout.exercisesLogged} exercise entries
              </p>
            </div>
          ) : (
            <Empty>No session logged for today.</Empty>
          )}
          <WorkoutForm name={d.workout.name} durationMin={d.workout.durationMin} />
        </Card>

        <Card title="Sleep" variant="metric">
          {d.sleep.hasData ? (
            <div className="text-sm">
              <p className="text-2xl font-semibold tabular-nums">
                {d.sleep.durationMin !== null
                  ? `${Math.floor(d.sleep.durationMin / 60)}h ${d.sleep.durationMin % 60}m`
                  : "—"}
              </p>
              <p className="muted">
                {shortTime(d.sleep.bedtime) ?? "—"} → {shortTime(d.sleep.wakeTime) ?? "—"} · target{" "}
                {d.sleep.targetHours}h
              </p>
              {d.sleep.isLastNight ? null : (
                <p className="mt-1 text-[var(--warn)]">
                  This entry is from {d.sleep.sleptOn}, not last night.
                </p>
              )}
            </div>
          ) : (
            <Empty>No sleep logged yet.</Empty>
          )}
          <SleepForm bedtime={shortTime(d.sleep.bedtime)} wakeTime={shortTime(d.sleep.wakeTime)} />
        </Card>

        <Card title="Daily completion" variant="metric">
          <div className="flex items-center gap-4">
            <Ring pct={score} label="Daily completion" />
            <p className="text-sm muted">
              {doneCount} of {habits.length} habits done. Missing one does not reset anything.
            </p>
          </div>
          <ul className="mt-3 space-y-1 text-sm">
            {habits.map((h) => (
              <li key={h.label} className="flex items-center gap-2">
                <span
                  className={`h-2 w-2 rounded-full ${
                    h.done ? "bg-[var(--good)]" : "bg-[var(--track)]"
                  }`}
                />
                <span className={h.done ? "" : "muted"}>{h.label}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* Tasks */}
      <Card title="Today's tasks">
        <div className="space-y-3">
          <TaskForm />
          <TaskList tasks={d.tasks.tasks} />
        </div>
      </Card>

      {/* Cross-module */}
      <SectionLabel>Everything else</SectionLabel>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {on("finance") ? (
        <Card
          title="Finance"
          action={<OpenLink href="/finance" />}
        >
          {d.finance.hasData ? (
            <div className="space-y-1 text-sm">
              <p>
                Net worth <span className="font-medium">{money(d.finance.netWorth, d.currency)}</span>
              </p>
              <p className="muted">
                This month: {money(d.finance.monthIncome, d.currency)} in,{" "}
                {money(d.finance.monthExpenses, d.currency)} out
              </p>
              <p className="muted">Debt: {money(d.finance.totalDebt, d.currency)}</p>
              {d.finance.topCategories.length > 0 ? (
                <div className="pt-2">
                  <p className="text-xs font-medium uppercase tracking-wide muted">
                    Where it went
                  </p>
                  <ul className="mt-1.5 space-y-1.5">
                    {d.finance.topCategories.map((c) => (
                      <li key={c.category}>
                        <div className="flex justify-between text-xs">
                          <span className="truncate">{c.category}</span>
                          <span className="shrink-0 tabular-nums muted">
                            {money(c.amount, d.currency)} · {c.share}%
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--track)]">
                          <div
                            className="h-full rounded-full bg-[var(--warn)]"
                            style={{ width: `${Math.max(4, c.share)}%` }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : (
            <Empty>
              No accounts, income or expenses recorded yet. Add your first account in the Finance
              module and the numbers here are calculated from it.
            </Empty>
          )}
        </Card>
        ) : null}

        {on("family") ? (
        <Card
          title="Family"
          action={<OpenLink href="/family" />}
        >
          {d.family.upcoming.length > 0 ? (
            <ul className="space-y-1 text-sm">
              {d.family.upcoming.map((e) => (
                <li key={e.id} className="flex justify-between gap-3">
                  <span className="line-clamp-2">{e.title}</span>
                  <span className="shrink-0 muted">{dateTimeIn(e.startsAt, d.timezone)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>
              {d.family.memberCount > 0
                ? "Nothing scheduled in the next seven days."
                : "No family members or events yet."}
            </Empty>
          )}
        </Card>
        ) : null}

        {on("home") ? (
        <Card
          title="Bills due"
          action={<OpenLink href="/home" />}
        >
          {d.bills.dueSoon.length > 0 ? (
            <ul className="space-y-1 text-sm">
              {d.bills.dueSoon.map((b) => (
                <li key={b.id} className="flex justify-between gap-3">
                  <span className="line-clamp-2">{b.name}</span>
                  <span className="shrink-0 muted">
                    {money(b.amount, d.currency)} · {b.nextDueOn ?? "—"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>
              {d.bills.hasData
                ? "Nothing due in the next seven days."
                : "No bills recorded yet."}
            </Empty>
          )}
        </Card>
        ) : null}

        {on("goals") ? (
        <Card
          title="Goals"
          action={<OpenLink href="/goals" />}
        >
          {d.goals.active.length > 0 ? (
            <ul className="space-y-2 text-sm">
              {d.goals.active.map((g) => (
                <li key={g.id}>
                  <div className="flex justify-between gap-3">
                    <span className="line-clamp-2">{g.title}</span>
                    {g.deadline ? <span className="shrink-0 muted">{g.deadline}</span> : null}
                  </div>
                  {g.target ? (
                    <>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--track)]">
                        <div
                          className="h-full bg-[var(--good)]"
                          style={{
                            width: `${Math.max(0, Math.min(100, ((g.current ?? 0) / g.target) * 100))}%`,
                          }}
                        />
                      </div>
                      <p className="mt-1 text-xs tabular-nums muted">
                        {(g.current ?? 0).toLocaleString("en-GB")} of{" "}
                        {g.target.toLocaleString("en-GB")}
                        {g.unit ? ` ${g.unit}` : ""}
                      </p>
                    </>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No active goals yet.</Empty>
          )}
        </Card>
        ) : null}

        {on("career") ? (
        <Card
          title="Career"
          action={<OpenLink href="/career" />}
        >
          {d.career.hasData ? (
            <div className="space-y-1 text-sm">
              {d.career.currentRole ? (
                <p>
                  {d.career.currentRole}
                  {d.career.employer ? ` at ${d.career.employer}` : ""}
                </p>
              ) : null}
              <p className="muted">
                {plural(d.career.openApplications, "open application")} ·{" "}
                {plural(d.career.activeProjects, "active project")}
              </p>
            </div>
          ) : (
            <Empty>No employment record, applications or projects yet.</Empty>
          )}
        </Card>
        ) : null}

        <Card title="Reminders">
          {d.reminders.upcoming.length > 0 ? (
            <ul className="space-y-1 text-sm">
              {d.reminders.upcoming.map((r) => (
                <li key={r.id} className="flex justify-between gap-3">
                  <span className="line-clamp-2">{r.title}</span>
                  <span className="shrink-0 muted">{dateTimeIn(r.remindAt, d.timezone)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No upcoming reminders.</Empty>
          )}
        </Card>
      </div>
    </div>
  );
}
