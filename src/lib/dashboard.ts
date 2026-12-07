import { createClient } from "@/lib/supabase/server";
import { addDays, greetingIn, startOfMonth, todayIn } from "@/lib/date";
import type { ModuleKey } from "@/lib/modules";

/**
 * Everything the Today dashboard shows, computed from stored rows.
 *
 * There is no sample data anywhere in this file. A section with no rows
 * reports `hasData: false` and the page renders an empty state that explains
 * how to start, rather than a plausible-looking number.
 */

export type WeightSummary = {
  hasData: boolean;
  latestKg: number | null;
  latestOn: string | null;
  previousKg: number | null;
  startingKg: number | null;
  targetKg: number | null;
  lostKg: number | null;
  remainingKg: number | null;
  progressPct: number | null;
};

export type NutritionSummary = {
  hasData: boolean;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fibreG: number;
  kcalTarget: number;
  proteinTargetG: number;
  kcalRemaining: number;
  proteinRemainingG: number;
  entryCount: number;
};

export type ActivitySummary = {
  hasData: boolean;
  steps: number;
  stepTarget: number;
  stepsRemaining: number;
  walkMinutes: number;
  activeMinutes: number;
};

export type WaterSummary = {
  hasData: boolean;
  ml: number;
  targetMl: number;
};

export type SleepSummary = {
  hasData: boolean;
  durationMin: number | null;
  targetHours: number;
  bedtime: string | null;
  wakeTime: string | null;
  quality: number | null;
  sleptOn: string | null;
};

export type WorkoutSummary = {
  hasData: boolean;
  sessionId: string | null;
  name: string | null;
  completed: boolean;
  durationMin: number | null;
  exercisesLogged: number;
};

export type FinanceSummary = {
  hasData: boolean;
  assets: number;
  liabilities: number;
  netWorth: number;
  monthIncome: number;
  monthExpenses: number;
  totalDebt: number;
  debtCount: number;
  accountsCount: number;
};

export type FamilySummary = {
  hasData: boolean;
  upcoming: Array<{ id: string; title: string; startsAt: string; category: string }>;
  memberCount: number;
};

export type BillsSummary = {
  hasData: boolean;
  dueSoon: Array<{ id: string; name: string; amount: number; nextDueOn: string | null }>;
  monthlyTotal: number;
};

export type GoalsSummary = {
  hasData: boolean;
  active: Array<{
    id: string;
    title: string;
    category: string;
    target: number | null;
    current: number | null;
    unit: string | null;
    deadline: string | null;
  }>;
};

export type TasksSummary = {
  hasData: boolean;
  tasks: Array<{ id: string; title: string; moduleKey: string; done: boolean; timeBlock: string | null }>;
};

export type RemindersSummary = {
  hasData: boolean;
  upcoming: Array<{ id: string; title: string; remindAt: string; moduleKey: string }>;
};

export type CareerSummary = {
  hasData: boolean;
  currentRole: string | null;
  employer: string | null;
  openApplications: number;
  activeProjects: number;
};

export type TodayData = {
  userId: string;
  email: string | null;
  displayName: string | null;
  timezone: string;
  today: string;
  greeting: string;
  currency: string;
  enabledModules: ModuleKey[];
  weight: WeightSummary;
  nutrition: NutritionSummary;
  activity: ActivitySummary;
  water: WaterSummary;
  sleep: SleepSummary;
  workout: WorkoutSummary;
  finance: FinanceSummary;
  family: FamilySummary;
  bills: BillsSummary;
  goals: GoalsSummary;
  tasks: TasksSummary;
  reminders: RemindersSummary;
  career: CareerSummary;
  briefing: string[];
};

const num = (v: unknown): number => (typeof v === "number" ? v : Number(v ?? 0) || 0);

/**
 * Next date a monthly bill falls due, given the day of the month it is paid on.
 * Clamps to the last day of short months, so a bill due on the 31st still shows
 * in February.
 */
function nextDueFromDay(dueDay: number, today: string): string | null {
  if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) return null;
  const [year, month, day] = today.split("-").map(Number);
  const clamp = (y: number, m: number) => {
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return new Date(Date.UTC(y, m - 1, Math.min(dueDay, daysInMonth)));
  };
  let due = clamp(year, month);
  if (due.getUTCDate() < day) due = clamp(year, month + 1);
  return due.toISOString().slice(0, 10);
}

export async function getTodayData(): Promise<TodayData | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  let { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) {
    // The signup trigger creates this row. If it is missing, create it here
    // rather than showing a broken dashboard.
    const { data: created } = await supabase
      .from("profiles")
      .insert({ id: user.id })
      .select("*")
      .maybeSingle();
    profile = created ?? {};
  }

  const timezone = (profile.timezone as string) || "Europe/London";
  const today = todayIn(timezone);
  const monthStart = startOfMonth(today);
  const in7 = addDays(today, 7);

  const [
    weightsRes,
    foodsRes,
    stepsRes,
    waterRes,
    sleepRes,
    sessionsRes,
    accountsRes,
    incomeRes,
    expensesRes,
    debtsRes,
    billsRes,
    eventsRes,
    membersRes,
    goalsRes,
    tasksRes,
    remindersRes,
    modulesRes,
    employmentRes,
    applicationsRes,
    projectsRes,
  ] = await Promise.all([
    supabase
      .from("weight_entries")
      .select("logged_on, weight_kg")
      .eq("user_id", user.id)
      .order("logged_on", { ascending: false })
      .limit(2),
    supabase
      .from("food_diary_entries")
      .select("kcal, protein_g, carbs_g, fat_g, fibre_g")
      .eq("user_id", user.id)
      .eq("logged_on", today),
    supabase
      .from("step_entries")
      .select("steps, walk_minutes, active_minutes")
      .eq("user_id", user.id)
      .eq("logged_on", today)
      .maybeSingle(),
    supabase.from("water_entries").select("amount_ml").eq("user_id", user.id).eq("logged_on", today),
    supabase
      .from("sleep_entries")
      .select("slept_on, bedtime, wake_time, duration_min, quality")
      .eq("user_id", user.id)
      .order("slept_on", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("workout_sessions")
      .select("id, name, completed, duration_min")
      .eq("user_id", user.id)
      .eq("session_date", today)
      .maybeSingle(),
    supabase.from("finance_accounts").select("balance, is_asset, account_type").eq("user_id", user.id),
    supabase
      .from("income_entries")
      .select("amount")
      .eq("user_id", user.id)
      .gte("received_on", monthStart),
    supabase
      .from("expense_entries")
      .select("amount")
      .eq("user_id", user.id)
      .gte("spent_on", monthStart),
    supabase.from("debts").select("balance").eq("user_id", user.id),
    supabase
      .from("bills")
      .select("id, name, amount, next_due_on, frequency")
      .eq("user_id", user.id),
    supabase
      .from("family_events")
      .select("id, title, starts_at, category")
      .eq("user_id", user.id)
      .gte("starts_at", `${today}T00:00:00Z`)
      .lte("starts_at", `${in7}T23:59:59Z`)
      .order("starts_at", { ascending: true })
      .limit(5),
    supabase.from("family_members").select("id").eq("user_id", user.id),
    supabase
      .from("goals")
      .select("id, title, category, target_value, current_value, unit, deadline")
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("created_at", { ascending: true })
      .limit(5),
    supabase
      .from("daily_tasks")
      .select("id, title, module_key, done, time_block")
      .eq("user_id", user.id)
      .eq("task_date", today)
      .order("created_at", { ascending: true }),
    supabase
      .from("reminders")
      .select("id, title, remind_at, module_key")
      .eq("user_id", user.id)
      .is("completed_at", null)
      .gte("remind_at", new Date().toISOString())
      .order("remind_at", { ascending: true })
      .limit(5),
    supabase
      .from("module_settings")
      .select("module_key, enabled")
      .eq("user_id", user.id)
      .eq("enabled", true),
    supabase
      .from("employment_records")
      .select("employer, role, is_current")
      .eq("user_id", user.id)
      .eq("is_current", true)
      .maybeSingle(),
    supabase
      .from("job_applications")
      .select("id, status")
      .eq("user_id", user.id)
      .not("status", "in", "(rejected,withdrawn)"),
    supabase
      .from("work_projects")
      .select("id, status")
      .eq("user_id", user.id)
      .eq("status", "active"),
  ]);

  const weights = weightsRes.data ?? [];
  const latestKg = weights[0] ? num(weights[0].weight_kg) : null;
  const previousKg = weights[1] ? num(weights[1].weight_kg) : null;
  const startingKg = profile.starting_weight_kg ? num(profile.starting_weight_kg) : null;
  const targetKg = profile.target_weight_kg ? num(profile.target_weight_kg) : null;
  const lostKg =
    startingKg !== null && latestKg !== null ? Number((startingKg - latestKg).toFixed(2)) : null;
  const remainingKg =
    latestKg !== null && targetKg !== null ? Number((latestKg - targetKg).toFixed(2)) : null;
  const progressPct =
    startingKg !== null && targetKg !== null && latestKg !== null && startingKg > targetKg
      ? Math.max(
          0,
          Math.min(100, Math.round(((startingKg - latestKg) / (startingKg - targetKg)) * 100)),
        )
      : null;

  const foods = foodsRes.data ?? [];
  const kcal = foods.reduce((s, f) => s + num(f.kcal), 0);
  const proteinG = foods.reduce((s, f) => s + num(f.protein_g), 0);
  const kcalTarget = num(profile.calorie_target) || 2000;
  const proteinTargetG = num(profile.protein_target_g) || 160;

  const stepRow = stepsRes.data;
  const stepTarget = num(profile.step_target) || 6000;
  const steps = stepRow ? num(stepRow.steps) : 0;

  const waterMl = (waterRes.data ?? []).reduce((s, w) => s + num(w.amount_ml), 0);

  const accounts = accountsRes.data ?? [];
  const assets = accounts.filter((a) => a.is_asset).reduce((s, a) => s + num(a.balance), 0);
  // A liability balance may be entered either way round: some people type the
  // amount they owe, others type a negative balance. What is owed is the
  // magnitude, so net worth is assets minus that either way.
  const liabilities = accounts
    .filter((a) => !a.is_asset)
    .reduce((s, a) => s + Math.abs(num(a.balance)), 0);
  const debts = debtsRes.data ?? [];
  const totalDebt = debts.reduce((s, d) => s + num(d.balance), 0);

  // Bills live in two tables: `bills` (finance module, has next_due_on) and
  // `home_bills` (home module, has due_day). The dashboard reads both so a
  // household bill shows up whichever module it was entered in.
  const { data: homeBills } = await supabase
    .from("home_bills")
    .select("id, name, amount, due_day, frequency")
    .eq("user_id", user.id);

  const financeBills = billsRes.data ?? [];
  const homeBillsDue = (homeBills ?? []).map((b) => ({
    id: b.id as string,
    name: b.name as string,
    amount: num(b.amount),
    nextDueOn: nextDueFromDay(Number(b.due_day), today),
  }));
  const allBills = [
    ...financeBills.map((b) => ({
      id: b.id as string,
      name: b.name as string,
      amount: num(b.amount),
      nextDueOn: (b.next_due_on as string) ?? null,
    })),
    ...homeBillsDue,
  ];
  const dueSoon = allBills
    .filter((b) => b.nextDueOn && b.nextDueOn <= in7)
    .sort((a, b) => (a.nextDueOn as string).localeCompare(b.nextDueOn as string))
    .slice(0, 5);
  const monthlyTotal = [
    ...financeBills.filter((b) => (b.frequency ?? "monthly") === "monthly"),
    ...(homeBills ?? []).filter((b) => (b.frequency ?? "monthly") === "monthly"),
  ].reduce((s, b) => s + num(b.amount), 0);

  const session = sessionsRes.data;
  let exercisesLogged = 0;
  if (session?.id) {
    const { count } = await supabase
      .from("exercise_performance")
      .select("id", { count: "exact", head: true })
      .eq("session_id", session.id);
    exercisesLogged = count ?? 0;
  }

  const tasks = (tasksRes.data ?? []).map((t) => ({
    id: t.id as string,
    title: t.title as string,
    moduleKey: (t.module_key as string) ?? "core",
    done: Boolean(t.done),
    timeBlock: (t.time_block as string) ?? null,
  }));

  const data: TodayData = {
    userId: user.id,
    email: user.email ?? null,
    displayName: (profile.display_name as string) ?? null,
    timezone,
    today,
    greeting: greetingIn(timezone),
    currency: (profile.currency as string) || "GBP",
    enabledModules: (modulesRes.data ?? []).map((m) => m.module_key as ModuleKey),
    weight: {
      hasData: latestKg !== null,
      latestKg,
      latestOn: weights[0] ? (weights[0].logged_on as string) : null,
      previousKg,
      startingKg,
      targetKg,
      lostKg,
      remainingKg,
      progressPct,
    },
    nutrition: {
      hasData: foods.length > 0,
      kcal: Math.round(kcal),
      proteinG: Math.round(proteinG),
      carbsG: Math.round(foods.reduce((s, f) => s + num(f.carbs_g), 0)),
      fatG: Math.round(foods.reduce((s, f) => s + num(f.fat_g), 0)),
      fibreG: Math.round(foods.reduce((s, f) => s + num(f.fibre_g), 0)),
      kcalTarget,
      proteinTargetG,
      kcalRemaining: Math.round(kcalTarget - kcal),
      proteinRemainingG: Math.round(proteinTargetG - proteinG),
      entryCount: foods.length,
    },
    activity: {
      hasData: Boolean(stepRow),
      steps,
      stepTarget,
      stepsRemaining: Math.max(0, stepTarget - steps),
      walkMinutes: stepRow ? num(stepRow.walk_minutes) : 0,
      activeMinutes: stepRow ? num(stepRow.active_minutes) : 0,
    },
    water: {
      hasData: waterMl > 0,
      ml: waterMl,
      targetMl: num(profile.water_target_ml) || 2500,
    },
    sleep: {
      hasData: Boolean(sleepRes.data),
      durationMin: sleepRes.data?.duration_min ?? null,
      targetHours: num(profile.sleep_target_hours) || 8,
      bedtime: sleepRes.data?.bedtime ?? null,
      wakeTime: sleepRes.data?.wake_time ?? null,
      quality: sleepRes.data?.quality ?? null,
      sleptOn: sleepRes.data?.slept_on ?? null,
    },
    workout: {
      hasData: Boolean(session),
      sessionId: session?.id ?? null,
      name: session?.name ?? null,
      completed: Boolean(session?.completed),
      durationMin: session?.duration_min ?? null,
      exercisesLogged,
    },
    finance: {
      hasData: accounts.length > 0 || debts.length > 0 || (incomeRes.data ?? []).length > 0,
      assets,
      liabilities,
      netWorth: assets - liabilities,
      monthIncome: (incomeRes.data ?? []).reduce((s, i) => s + num(i.amount), 0),
      monthExpenses: (expensesRes.data ?? []).reduce((s, e) => s + num(e.amount), 0),
      totalDebt,
      debtCount: debts.length,
      accountsCount: accounts.length,
    },
    family: {
      hasData: (membersRes.data ?? []).length > 0 || (eventsRes.data ?? []).length > 0,
      upcoming: (eventsRes.data ?? []).map((e) => ({
        id: e.id as string,
        title: e.title as string,
        startsAt: e.starts_at as string,
        category: (e.category as string) ?? "appointment",
      })),
      memberCount: (membersRes.data ?? []).length,
    },
    bills: { hasData: allBills.length > 0, dueSoon, monthlyTotal },
    goals: {
      hasData: (goalsRes.data ?? []).length > 0,
      active: (goalsRes.data ?? []).map((g) => ({
        id: g.id as string,
        title: g.title as string,
        category: g.category as string,
        target: g.target_value === null ? null : num(g.target_value),
        current: g.current_value === null ? null : num(g.current_value),
        unit: (g.unit as string) ?? null,
        deadline: (g.deadline as string) ?? null,
      })),
    },
    tasks: { hasData: tasks.length > 0, tasks },
    reminders: {
      hasData: (remindersRes.data ?? []).length > 0,
      upcoming: (remindersRes.data ?? []).map((r) => ({
        id: r.id as string,
        title: r.title as string,
        remindAt: r.remind_at as string,
        moduleKey: (r.module_key as string) ?? "core",
      })),
    },
    career: {
      hasData: Boolean(employmentRes.data) || (applicationsRes.data ?? []).length > 0,
      currentRole: employmentRes.data?.role ?? null,
      employer: employmentRes.data?.employer ?? null,
      openApplications: (applicationsRes.data ?? []).length,
      activeProjects: (projectsRes.data ?? []).length,
    },
    briefing: [],
  };

  data.briefing = buildBriefing(data);
  return data;
}

/**
 * A daily briefing built from the rows that exist, and nothing else.
 *
 * This is rule-based, not AI: it reads the same numbers the cards show and
 * says what they mean. When the assistant module ships it takes this over
 * with a model, and the rule-based version stays as the fallback.
 */
function buildBriefing(d: TodayData): string[] {
  const lines: string[] = [];

  if (d.weight.hasData && d.weight.latestKg !== null) {
    const delta =
      d.weight.previousKg !== null
        ? ` (${(d.weight.latestKg - d.weight.previousKg >= 0 ? "+" : "")}${(d.weight.latestKg - d.weight.previousKg).toFixed(1)} kg on your previous entry)`
        : "";
    lines.push(`Latest weight is ${d.weight.latestKg.toFixed(1)} kg${delta}.`);
    if (d.weight.remainingKg !== null && d.weight.remainingKg > 0) {
      lines.push(`${d.weight.remainingKg.toFixed(1)} kg to go to reach your target.`);
    } else if (d.weight.remainingKg !== null) {
      lines.push("You are at or below your target weight.");
    }
  } else {
    lines.push("No weight logged yet. Weighing in takes ten seconds and is the single most useful thing you can record.");
  }

  if (d.nutrition.hasData) {
    lines.push(
      `${d.nutrition.kcal} of ${d.nutrition.kcalTarget} kcal logged, ${d.nutrition.proteinG} of ${d.nutrition.proteinTargetG} g protein.`,
    );
    if (d.nutrition.proteinRemainingG > 0) {
      lines.push(`You have ${d.nutrition.proteinRemainingG} g of protein left today.`);
    }
  } else {
    lines.push("Nothing logged in your food diary today.");
  }

  if (d.activity.hasData) {
    lines.push(
      d.activity.stepsRemaining > 0
        ? `${d.activity.steps.toLocaleString("en-GB")} steps so far, ${d.activity.stepsRemaining.toLocaleString("en-GB")} to reach today's target.`
        : `Step target reached: ${d.activity.steps.toLocaleString("en-GB")} steps.`,
    );
  }

  if (d.workout.hasData) {
    lines.push(
      d.workout.completed
        ? `Today's workout is done${d.workout.durationMin ? ` in ${d.workout.durationMin} minutes` : ""}.`
        : `Today's workout (${d.workout.name}) is logged but not marked complete.`,
    );
  }

  if (d.bills.dueSoon.length > 0) {
    lines.push(`${d.bills.dueSoon.length} bill(s) due within seven days.`);
  }

  if (d.family.upcoming.length > 0) {
    lines.push(`${d.family.upcoming.length} family commitment(s) in the next week.`);
  }

  if (lines.length === 0) {
    lines.push("Nothing is logged yet today. Start with your weight, then add a task or a meal.");
  }

  return lines;
}
