import Link from "next/link";
import { redirect } from "next/navigation";
import { StepsForm, TaskForm, TaskList, WaterButtons, WeightForm } from "@/components/forms";
import { getTodayData } from "@/lib/dashboard";
import { longDateIn, money } from "@/lib/date";

export const dynamic = "force-dynamic";

function Card({
  title,
  children,
  action,
}: {
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="card p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm muted">{children}</p>;
}

function Ring({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 64 64" className="h-16 w-16 shrink-0" aria-hidden>
      <circle cx="32" cy="32" r={r} fill="none" stroke="var(--border)" strokeWidth="6" />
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
    { label: "Last night's sleep logged", done: d.sleep.hasData },
  ];
  const doneCount = habits.filter((h) => h.done).length;
  const score = Math.round((doneCount / habits.length) * 100);

  const kcalPct = d.nutrition.kcalTarget
    ? (d.nutrition.kcal / d.nutrition.kcalTarget) * 100
    : 0;
  const proteinPct = d.nutrition.proteinTargetG
    ? (d.nutrition.proteinG / d.nutrition.proteinTargetG) * 100
    : 0;

  return (
    <div className="space-y-6">
      {/* Welcome */}
      <header className="space-y-1">
        <p className="text-xs uppercase tracking-wide muted">{longDateIn(d.today, d.timezone)}</p>
        <h1 className="text-2xl font-semibold tracking-tight">
          {d.greeting}
          {d.displayName ? `, ${d.displayName.split(" ")[0]}` : ""}
        </h1>
        <p className="text-sm muted">
          {d.weight.hasData && d.weight.latestKg !== null
            ? `${d.weight.latestKg.toFixed(1)} kg now` +
              (d.weight.targetKg ? `, target ${d.weight.targetKg.toFixed(0)} kg` : "") +
              (d.weight.remainingKg !== null && d.weight.remainingKg > 0
                ? `, ${d.weight.remainingKg.toFixed(1)} kg to go.`
                : ".")
            : "Nothing is logged yet today. Start with your weight."}
        </p>
      </header>

      {/* Briefing */}
      <section className="card p-4">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-medium">Today&apos;s briefing</h2>
          <span className="text-[11px] muted">from your stored data</span>
        </div>
        <ul className="space-y-1.5 text-sm">
          {d.briefing.map((line, i) => (
            <li key={i} className="flex gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--good)]" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Performance cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card title="Weight">
          {d.weight.hasData && d.weight.latestKg !== null ? (
            <div className="mb-3 flex items-center gap-4">
              <Ring pct={d.weight.progressPct ?? 0} />
              <div className="text-sm">
                <p className="text-xl font-semibold">{d.weight.latestKg.toFixed(1)} kg</p>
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
          <WeightForm today={d.today} latestKg={d.weight.latestKg} />
        </Card>

        <Card title="Calories">
          <div className="flex items-center gap-4">
            <Ring pct={kcalPct} />
            <div className="text-sm">
              <p className="text-xl font-semibold">
                {d.nutrition.kcal.toLocaleString("en-GB")}{" "}
                <span className="text-sm font-normal muted">
                  / {d.nutrition.kcalTarget.toLocaleString("en-GB")} kcal
                </span>
              </p>
              <p className="muted">
                {d.nutrition.kcalRemaining >= 0
                  ? `${d.nutrition.kcalRemaining.toLocaleString("en-GB")} kcal remaining`
                  : `${Math.abs(d.nutrition.kcalRemaining).toLocaleString("en-GB")} kcal over`}
              </p>
              <p className="muted">
                {d.nutrition.carbsG}g carbs · {d.nutrition.fatG}g fat · {d.nutrition.fibreG}g fibre
              </p>
            </div>
          </div>
          {d.nutrition.hasData ? null : (
            <p className="mt-3 text-sm muted">
              Nothing logged today. The food diary lives in the Fitness module.
            </p>
          )}
        </Card>

        <Card title="Protein">
          <div className="flex items-center gap-4">
            <Ring pct={proteinPct} />
            <div className="text-sm">
              <p className="text-xl font-semibold">
                {d.nutrition.proteinG}g{" "}
                <span className="text-sm font-normal muted">/ {d.nutrition.proteinTargetG}g</span>
              </p>
              <p className="muted">
                {d.nutrition.proteinRemainingG > 0
                  ? `${d.nutrition.proteinRemainingG}g to go`
                  : "target reached"}
              </p>
            </div>
          </div>
        </Card>

        <Card title="Steps">
          <p className="text-xl font-semibold">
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

        <Card title="Water">
          <p className="text-xl font-semibold">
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
            <Empty>
              No session logged for today. The workout planner is part of the Fitness module.
            </Empty>
          )}
        </Card>

        <Card title="Sleep">
          {d.sleep.hasData ? (
            <div className="text-sm">
              <p className="text-xl font-semibold">
                {d.sleep.durationMin !== null
                  ? `${Math.floor(d.sleep.durationMin / 60)}h ${d.sleep.durationMin % 60}m`
                  : "—"}
              </p>
              <p className="muted">
                {d.sleep.bedtime ?? "—"} → {d.sleep.wakeTime ?? "—"} · target{" "}
                {d.sleep.targetHours}h
              </p>
            </div>
          ) : (
            <Empty>No sleep logged. Record bedtime and wake time in the Fitness module.</Empty>
          )}
        </Card>

        <Card title="Daily completion">
          <div className="flex items-center gap-4">
            <Ring pct={score} />
            <p className="text-sm muted">
              {doneCount} of {habits.length} habits done. Missing one does not reset anything.
            </p>
          </div>
          <ul className="mt-3 space-y-1 text-sm">
            {habits.map((h) => (
              <li key={h.label} className="flex items-center gap-2">
                <span
                  className={`h-2 w-2 rounded-full ${
                    h.done ? "bg-[var(--good)]" : "bg-[var(--border)]"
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
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card
          title="Finance"
          action={
            <Link href="/finance" className="text-xs muted underline">
              Open
            </Link>
          }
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
            </div>
          ) : (
            <Empty>
              No accounts, income or expenses recorded yet. Add your first account in the Finance
              module and the numbers here are calculated from it.
            </Empty>
          )}
        </Card>

        <Card
          title="Family"
          action={
            <Link href="/family" className="text-xs muted underline">
              Open
            </Link>
          }
        >
          {d.family.upcoming.length > 0 ? (
            <ul className="space-y-1 text-sm">
              {d.family.upcoming.map((e) => (
                <li key={e.id} className="flex justify-between gap-2">
                  <span className="truncate">{e.title}</span>
                  <span className="shrink-0 muted">{e.startsAt.slice(0, 10)}</span>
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

        <Card
          title="Bills due"
          action={
            <Link href="/home" className="text-xs muted underline">
              Open
            </Link>
          }
        >
          {d.bills.dueSoon.length > 0 ? (
            <ul className="space-y-1 text-sm">
              {d.bills.dueSoon.map((b) => (
                <li key={b.id} className="flex justify-between gap-2">
                  <span className="truncate">{b.name}</span>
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

        <Card
          title="Goals"
          action={
            <Link href="/goals" className="text-xs muted underline">
              Open
            </Link>
          }
        >
          {d.goals.active.length > 0 ? (
            <ul className="space-y-2 text-sm">
              {d.goals.active.map((g) => (
                <li key={g.id}>
                  <div className="flex justify-between gap-2">
                    <span className="truncate">{g.title}</span>
                    {g.deadline ? <span className="shrink-0 muted">{g.deadline}</span> : null}
                  </div>
                  {g.target ? (
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--border)]">
                      <div
                        className="h-full bg-[var(--good)]"
                        style={{
                          width: `${Math.max(0, Math.min(100, ((g.current ?? 0) / g.target) * 100))}%`,
                        }}
                      />
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No active goals yet.</Empty>
          )}
        </Card>

        <Card
          title="Career"
          action={
            <Link href="/career" className="text-xs muted underline">
              Open
            </Link>
          }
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
                {d.career.openApplications} open application(s) · {d.career.activeProjects} active
                project(s)
              </p>
            </div>
          ) : (
            <Empty>No employment record, applications or projects yet.</Empty>
          )}
        </Card>

        <Card title="Reminders">
          {d.reminders.upcoming.length > 0 ? (
            <ul className="space-y-1 text-sm">
              {d.reminders.upcoming.map((r) => (
                <li key={r.id} className="flex justify-between gap-2">
                  <span className="truncate">{r.title}</span>
                  <span className="shrink-0 muted">{r.remindAt.slice(0, 16).replace("T", " ")}</span>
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
