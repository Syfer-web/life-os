import { createClient } from "@/lib/supabase/server";
import { addDays, greetingIn, localDateOf, startOfMonth, todayIn } from "@/lib/date";
import { mergeBills, netWorthFrom } from "@/lib/finance";
import { isLastNight, plural } from "@/lib/health";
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
  /** Oldest to newest, for the trend line. */
  trend: Array<{ on: string; kg: number }>;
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
  /** False when the person has not set these, so the UI can say so. */
  targetsSet: boolean;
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
  /** True only when the entry is from this morning or yesterday morning. */
  isLastNight: boolean;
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
  /** Where this month's spending went, largest first. */
  topCategories: Array<{ category: string; amount: number; share: number }>;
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
  /** Today's food entries, in the order they were logged. */
  foods: TodayFood[];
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
  briefing: BriefingLine[];
  /** Tables that could not be read. Rendered as a banner, never as "no data". */
  errors: string[];
};

const num = (v: unknown): number => (typeof v === "number" ? v : Number(v ?? 0) || 0);

/** One line of today's food diary. */
export type TodayFood = {
  name: string;
  mealCategory: string;
  quantity: number;
  unit: string;
  kcal: number;
  proteinG: number;
};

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
  const monthEnd = addDays(startOfMonth(addDays(today, 32)), -1);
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
      .limit(30),
    supabase
      .from("food_diary_entries")
      .select("name, meal_category, quantity, unit, kcal, protein_g, carbs_g, fat_g, fibre_g")
      .eq("user_id", user.id)
      .eq("logged_on", today)
      .order("id", { ascending: true }),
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
      .order("created_at", { ascending: false })
      .limit(1),
    supabase.from("finance_accounts").select("balance, is_asset, account_type").eq("user_id", user.id),
    supabase
      .from("income_entries")
      .select("amount")
      .eq("user_id", user.id)
      .gte("received_on", monthStart)
      .lte("received_on", monthEnd),
    supabase
      .from("expense_entries")
      .select("amount, category")
      .eq("user_id", user.id)
      .gte("spent_on", monthStart)
      .lte("spent_on", monthEnd),
    supabase.from("debts").select("balance, account_id").eq("user_id", user.id),
    supabase
      .from("bills")
      .select("id, name, amount, next_due_on, frequency")
      .eq("user_id", user.id),
    supabase
      .from("family_events")
      .select("id, title, starts_at, category")
      .eq("user_id", user.id)
      // Widened by a day each side: the bounds are UTC, so an event that is
      // "today" in the user's own time zone can sit outside a UTC window.
      .gte("starts_at", `${addDays(today, -1)}T00:00:00Z`)
      .lte("starts_at", `${addDays(in7, 1)}T23:59:59Z`)
      .order("starts_at", { ascending: true })
      .limit(20),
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
      .order("started_on", { ascending: false })
      .limit(1),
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
    startingKg !== null && targetKg !== null && latestKg !== null && startingKg !== targetKg
      ? Math.max(
          0,
          Math.min(
            100,
            Math.round(
              ((latestKg - startingKg) / (targetKg - startingKg)) * 100,
            ),
          ),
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
  const debts = debtsRes.data ?? [];
  const finance = netWorthFrom(accounts, debts);
  const totalDebt = finance.debtsTotal;

  // Bills live in two tables: `bills` (finance module, has next_due_on) and
  // `home_bills` (home module, has due_day). Both are shown, and the same
  // real-world bill entered in both is counted once.
  const { data: homeBills } = await supabase
    .from("home_bills")
    .select("id, name, amount, due_day, frequency")
    .eq("user_id", user.id);

  const { all: allBills, dueSoon, monthlyTotal } = mergeBills(
    billsRes.data ?? [],
    homeBills ?? [],
    today,
    in7,
  );

  const session = sessionsRes.data?.[0] ?? null;
  let exercisesLogged = 0;
  if (session?.id) {
    const { count } = await supabase
      .from("exercise_performance")
      .select("id", { count: "exact", head: true })
      .eq("session_id", session.id)
      .eq("user_id", user.id);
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
      trend: weights
        .slice()
        .reverse()
        .map((w) => ({ on: w.logged_on as string, kg: Number(w.weight_kg) })),
    },
    foods: foods.map((f) => ({
      name: String(f.name ?? ""),
      mealCategory: String(f.meal_category ?? "snack"),
      quantity: num(f.quantity),
      unit: String(f.unit ?? ""),
      kcal: Math.round(num(f.kcal)),
      proteinG: Math.round(num(f.protein_g)),
    })),
    nutrition: {
      hasData: foods.length > 0,
      kcal: Math.round(kcal),
      proteinG: Math.round(proteinG),
      carbsG: Math.round(foods.reduce((s, f) => s + num(f.carbs_g), 0)),
      fatG: Math.round(foods.reduce((s, f) => s + num(f.fat_g), 0)),
      fibreG: Math.round(foods.reduce((s, f) => s + num(f.fibre_g), 0)),
      kcalTarget,
      proteinTargetG,
      targetsSet:
        profile.calorie_target !== null &&
        profile.calorie_target !== undefined &&
        profile.protein_target_g !== null &&
        profile.protein_target_g !== undefined,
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
      isLastNight: isLastNight(sleepRes.data?.slept_on as string | undefined, today),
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
      hasData:
        accounts.length > 0 ||
        debts.length > 0 ||
        (incomeRes.data ?? []).length > 0 ||
        (expensesRes.data ?? []).length > 0,
      assets: finance.assets,
      liabilities: finance.liabilities,
      netWorth: finance.netWorth,
      monthIncome: (incomeRes.data ?? []).reduce((s, i) => s + num(i.amount), 0),
      monthExpenses: (expensesRes.data ?? []).reduce((s, e) => s + num(e.amount), 0),
      totalDebt,
      debtCount: debts.length,
      accountsCount: accounts.length,
      topCategories: topCategories(
        (expensesRes.data ?? []) as Array<{ amount: number; category: string }>,
      ),
    },
    family: {
      hasData: (membersRes.data ?? []).length > 0 || (eventsRes.data ?? []).length > 0,
      upcoming: (eventsRes.data ?? [])
        .filter((e) => {
          const local = localDateOf(e.starts_at as string, timezone);
          return local >= today && local <= in7;
        })
        .slice(0, 5)
        .map((e) => ({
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
      hasData:
        (employmentRes.data ?? []).length > 0 ||
        (applicationsRes.data ?? []).length > 0 ||
        (projectsRes.data ?? []).length > 0,
      currentRole: employmentRes.data?.[0]?.role ?? null,
      employer: employmentRes.data?.[0]?.employer ?? null,
      openApplications: (applicationsRes.data ?? []).length,
      activeProjects: (projectsRes.data ?? []).length,
    },
    briefing: [],
    errors: [],
  };

  // A query that failed must not render as an empty day: a missing column or a
  // revoked grant would otherwise read as "you have no weight, no money, no
  // family". Collect the failures and show them.
  const failures: Array<[string, { message: string } | null]> = [
    ["weight", weightsRes.error],
    ["food diary", foodsRes.error],
    ["steps", stepsRes.error],
    ["water", waterRes.error],
    ["sleep", sleepRes.error],
    ["workouts", sessionsRes.error],
    ["accounts", accountsRes.error],
    ["income", incomeRes.error],
    ["expenses", expensesRes.error],
    ["debts", debtsRes.error],
    ["bills", billsRes.error],
    ["family events", eventsRes.error],
    ["family members", membersRes.error],
    ["goals", goalsRes.error],
    ["tasks", tasksRes.error],
    ["reminders", remindersRes.error],
    ["module settings", modulesRes.error],
    ["employment", employmentRes.error],
    ["applications", applicationsRes.error],
    ["projects", projectsRes.error],
  ];
  data.errors = failures
    .filter(([, err]) => err)
    .map(([label, err]) => `${label}: ${err?.message ?? "query failed"}`);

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
/**
 * One line of the daily briefing.
 *
 * `kind` lets the page group the day instead of printing a flat list: things
 * that need attention, things already done, and plain information.
 */
export type BriefingLine = {
  text: string;
  kind: "attention" | "done" | "info";
};

/** The four categories that took the most this month, with their share. */
function topCategories(
  rows: Array<{ amount: number; category: string }>,
): Array<{ category: string; amount: number; share: number }> {
  const totals = new Map<string, number>();
  let all = 0;
  for (const row of rows) {
    const amount = Number(row.amount) || 0;
    totals.set(row.category, (totals.get(row.category) ?? 0) + amount);
    all += amount;
  }
  if (all === 0) return [];
  return [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([category, amount]) => ({
      category,
      amount,
      share: Math.round((amount / all) * 100),
    }));
}

function buildBriefing(d: TodayData): BriefingLine[] {
  const lines: BriefingLine[] = [];
  const add = (kind: BriefingLine["kind"], text: string) => lines.push({ kind, text });

  if (d.weight.hasData && d.weight.latestKg !== null) {
    const delta =
      d.weight.previousKg !== null
        ? ` (${(d.weight.latestKg - d.weight.previousKg >= 0 ? "+" : "")}${(d.weight.latestKg - d.weight.previousKg).toFixed(1)} kg on your previous entry)`
        : "";
    add("info", `Latest weight is ${d.weight.latestKg.toFixed(1)} kg${delta}.`);
    if (d.weight.remainingKg !== null && d.weight.remainingKg > 0) {
      add("info", `${d.weight.remainingKg.toFixed(1)} kg to go to reach your target.`);
    } else if (d.weight.remainingKg !== null) {
      add("done", "You are at or below your target weight.");
    }
  } else {
    add("attention", "No weight logged yet. Weighing in takes ten seconds and is the single most useful thing you can record.");
  }

  if (d.nutrition.hasData) {
    add(
      "info",
      `${d.nutrition.kcal.toLocaleString("en-GB")} of ${d.nutrition.kcalTarget.toLocaleString("en-GB")} kcal logged, ${d.nutrition.proteinG} of ${d.nutrition.proteinTargetG} g protein.`,
    );
    if (d.nutrition.proteinRemainingG > 0) {
      add("attention", `You have ${d.nutrition.proteinRemainingG} g of protein left today.`);
    }
  } else {
    add("attention", "Nothing logged in your food diary today.");
  }

  if (d.activity.hasData) {
    if (d.activity.stepsRemaining > 0) {
      add(
        "attention",
        `${d.activity.steps.toLocaleString("en-GB")} steps so far, ${d.activity.stepsRemaining.toLocaleString("en-GB")} to reach today's target.`,
      );
    } else {
      add("done", `Step target reached: ${d.activity.steps.toLocaleString("en-GB")} steps.`);
    }
  }

  if (d.sleep.hasData && !d.sleep.isLastNight) {
    add("attention", `Your last sleep entry is from ${d.sleep.sleptOn}, not last night.`);
  }

  if (d.workout.hasData) {
    if (d.workout.completed) {
      add(
        "done",
        `Today's workout is done${d.workout.durationMin ? ` in ${d.workout.durationMin} minutes` : ""}.`,
      );
    } else {
      add("attention", `Today's workout (${d.workout.name}) is logged but not marked complete.`);
    }
  }

  if (d.bills.dueSoon.length > 0) {
    add("attention", `${plural(d.bills.dueSoon.length, "bill")} due within seven days.`);
  }

  if (d.family.upcoming.length > 0) {
    add("info", `${plural(d.family.upcoming.length, "family commitment")} in the next week.`);
  }

  if (lines.length === 0) {
    add("info", "Nothing is logged yet today. Start with your weight, then add a task or a meal.");
  }

  return lines;
}
