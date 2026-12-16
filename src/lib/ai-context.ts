import type { SupabaseClient } from "@supabase/supabase-js";
import { todayIn } from "@/lib/date";

/**
 * A compact plain-text snapshot of the owner's own rows, for the answer model.
 *
 * The model cannot see the database. It answers from this text, so the shape
 * here decides both what it can answer and what it costs: every row in the
 * block is input the owner pays for on every question. Sections are capped and
 * the totals are pre-computed, because sending raw rows and asking the model to
 * add them up is both slower and less reliable than sending the sum.
 *
 * The text states today's date and the owner's time zone at the top, so
 * "this month" and "last week" resolve against the right calendar.
 */
export async function buildAiContext(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ context: string; basis: string[] }> {
  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "display_name, timezone, currency, calorie_target, protein_target_g, target_weight_kg, starting_weight_kg, step_target, sleep_target_hours, water_target_ml, units_weight",
    )
    .eq("id", userId)
    .maybeSingle();

  const timezone = (profile?.timezone as string) || "Europe/London";
  const today = todayIn(timezone);
  const basis: string[] = [];
  const out: string[] = [];

  out.push(`Today is ${today}. Time zone ${timezone}. Currency ${profile?.currency ?? "GBP"}.`);
  out.push(
    `Targets: ${profile?.calorie_target ?? "unset"} kcal, ${profile?.protein_target_g ?? "unset"}g protein, ` +
      `${profile?.step_target ?? "unset"} steps, ${profile?.sleep_target_hours ?? "unset"}h sleep, ` +
      `${profile?.water_target_ml ?? "unset"}ml water, target weight ${profile?.target_weight_kg ?? "unset"} kg.`,
  );

  // ---- weight -------------------------------------------------------------
  const { data: weight } = await supabase
    .from("weight_entries")
    .select("logged_on, weight_kg, kcal_min, kcal_max, note")
    .eq("user_id", userId)
    .order("logged_on", { ascending: false })
    .limit(120);
  if (weight?.length) {
    basis.push(`${weight.length} weight entries`);
    const rows = weight
      .map((w) => {
        const kcal =
          w.kcal_min != null && w.kcal_max != null
            ? `, ${w.kcal_min}${w.kcal_max !== w.kcal_min ? `-${w.kcal_max}` : ""} kcal`
            : "";
        return `${w.logged_on} ${w.weight_kg}kg${kcal}${w.note ? ` (${w.note})` : ""}`;
      })
      .join("\n");
    out.push(`\nWEIGHT, newest first (${weight.length} entries):\n${rows}`);
  } else {
    out.push("\nWEIGHT: no entries.");
  }

  // ---- food, as daily totals ----------------------------------------------
  const { data: food } = await supabase
    .from("food_diary_entries")
    .select("logged_on, kcal, protein_g, carbs_g, fat_g, fibre_g")
    .eq("user_id", userId)
    .gte("logged_on", isoDaysAgo(today, 30))
    .order("logged_on", { ascending: false });
  if (food?.length) {
    basis.push(`${food.length} food entries over 30 days`);
    const byDay = new Map<string, { kcal: number; p: number; c: number; f: number; fib: number; n: number }>();
    for (const row of food) {
      const d = byDay.get(row.logged_on) ?? { kcal: 0, p: 0, c: 0, f: 0, fib: 0, n: 0 };
      d.kcal += Number(row.kcal) || 0;
      d.p += Number(row.protein_g) || 0;
      d.c += Number(row.carbs_g) || 0;
      d.f += Number(row.fat_g) || 0;
      d.fib += Number(row.fibre_g) || 0;
      d.n += 1;
      byDay.set(row.logged_on, d);
    }
    const rows = [...byDay.entries()]
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([day, d]) => `${day} ${Math.round(d.kcal)} kcal, ${Math.round(d.p)}g protein, ${Math.round(d.c)}g carbs, ${Math.round(d.f)}g fat, ${Math.round(d.fib)}g fibre (${d.n} items)`)
      .join("\n");
    out.push(`\nFOOD, daily totals from logged items, newest first:\n${rows}`);
    out.push(
      "Note: these are totals of items the owner actually logged. A day with few items is an incomplete log, not a low-calorie day.",
    );
  } else {
    out.push("\nFOOD: no entries in the last 30 days.");
  }

  // ---- sleep --------------------------------------------------------------
  const { data: sleep } = await supabase
    .from("sleep_entries")
    .select("slept_on, duration_min, quality")
    .eq("user_id", userId)
    .gte("slept_on", isoDaysAgo(today, 30))
    .order("slept_on", { ascending: false });
  if (sleep?.length) {
    basis.push(`${sleep.length} sleep entries`);
    out.push(
      `\nSLEEP, newest first:\n${sleep
        .map((s) => `${s.slept_on} ${s.duration_min ?? "?"} min${s.quality ? `, quality ${s.quality}` : ""}`)
        .join("\n")}`,
    );
  }

  // ---- steps --------------------------------------------------------------
  const { data: steps } = await supabase
    .from("step_entries")
    .select("logged_on, steps")
    .eq("user_id", userId)
    .gte("logged_on", isoDaysAgo(today, 30))
    .order("logged_on", { ascending: false });
  if (steps?.length) {
    basis.push(`${steps.length} step entries`);
    out.push(`\nSTEPS, newest first:\n${steps.map((s) => `${s.logged_on} ${s.steps}`).join("\n")}`);
  }

  // ---- water --------------------------------------------------------------
  // Several drinks are logged per day, so the total is what answers a question.
  const { data: water } = await supabase
    .from("water_entries")
    .select("logged_on, amount_ml")
    .eq("user_id", userId)
    .gte("logged_on", isoDaysAgo(today, 30))
    .order("logged_on", { ascending: false });
  if (water?.length) {
    const perDay = new Map<string, number>();
    for (const w of water) {
      perDay.set(w.logged_on, (perDay.get(w.logged_on) ?? 0) + Number(w.amount_ml ?? 0));
    }
    basis.push(`${water.length} water entries`);
    out.push(
      `\nWATER, newest first, ml per day:\n${Array.from(perDay)
        .map(([day, ml]) => `${day} ${ml}`)
        .join("\n")}`,
    );
  }

  // ---- workouts -----------------------------------------------------------
  const { data: workouts } = await supabase
    .from("workout_sessions")
    .select("session_date, name, duration_min, completed")
    .eq("user_id", userId)
    .gte("session_date", isoDaysAgo(today, 60))
    .order("session_date", { ascending: false });
  if (workouts?.length) {
    basis.push(`${workouts.length} workout sessions`);
    out.push(
      `\nWORKOUTS, newest first:\n${workouts
        .map((w) => `${w.session_date} ${w.name ?? "session"}${w.duration_min ? ` ${w.duration_min} min` : ""}${w.completed ? " completed" : " not completed"}`)
        .join("\n")}`,
    );
  }

  // ---- finance ------------------------------------------------------------
  const { data: accounts } = await supabase
    .from("finance_accounts")
    .select("name, account_type, balance, is_asset, currency")
    .eq("user_id", userId);
  if (accounts?.length) {
    basis.push(`${accounts.length} finance accounts`);
    out.push(
      `\nACCOUNTS:\n${accounts
        .map((a) => `${a.name} (${a.account_type}) ${a.balance} ${a.currency ?? profile?.currency ?? "GBP"} ${a.is_asset ? "asset" : "liability"}`)
        .join("\n")}`,
    );
  }

  const { data: expenses } = await supabase
    .from("expense_entries")
    .select("spent_on, amount, category, merchant")
    .eq("user_id", userId)
    .gte("spent_on", isoDaysAgo(today, 90))
    .order("spent_on", { ascending: false })
    .limit(200);
  if (expenses?.length) {
    basis.push(`${expenses.length} expenses over 90 days`);
    const byCat = new Map<string, number>();
    let total = 0;
    for (const e of expenses) {
      const amount = Number(e.amount) || 0;
      total += amount;
      byCat.set(e.category ?? "uncategorised", (byCat.get(e.category ?? "uncategorised") ?? 0) + amount);
    }
    const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
    out.push(
      `\nEXPENSES, last 90 days: total ${total.toFixed(2)}.\nBy category:\n${cats
        .map(([c, v]) => `${c} ${v.toFixed(2)}`)
        .join("\n")}`,
    );
  }

  const { data: income } = await supabase
    .from("income_entries")
    .select("received_on, amount, category, source")
    .eq("user_id", userId)
    .gte("received_on", isoDaysAgo(today, 90))
    .order("received_on", { ascending: false })
    .limit(100);
  if (income?.length) {
    basis.push(`${income.length} income entries`);
    const total = income.reduce((s, i) => s + (Number(i.amount) || 0), 0);
    out.push(`\nINCOME, last 90 days: total ${total.toFixed(2)} from ${income.length} entries.`);
  }

  // ---- goals, tasks, reminders -------------------------------------------
  const { data: goals } = await supabase
    .from("goals")
    .select("title, category, target_value, current_value, unit, deadline, status")
    .eq("user_id", userId)
    .neq("status", "completed")
    .limit(20);
  if (goals?.length) {
    basis.push(`${goals.length} active goals`);
    out.push(
      `\nGOALS:\n${goals
        .map((g) => `${g.title} (${g.category ?? "-"}) ${g.current_value ?? "?"} of ${g.target_value ?? "?"} ${g.unit ?? ""}${g.deadline ? `, due ${g.deadline}` : ""}`)
        .join("\n")}`,
    );
  }

  const { data: tasks } = await supabase
    .from("daily_tasks")
    .select("task_date, title, done")
    .eq("user_id", userId)
    .eq("done", false)
    .order("task_date", { ascending: true })
    .limit(30);
  if (tasks?.length) {
    basis.push(`${tasks.length} open tasks`);
    out.push(`\nOPEN TASKS:\n${tasks.map((t) => `${t.task_date} ${t.title}`).join("\n")}`);
  }

  const { data: reminders } = await supabase
    .from("reminders")
    .select("title, remind_at")
    .eq("user_id", userId)
    .is("completed_at", null)
    .order("remind_at", { ascending: true })
    .limit(20);
  if (reminders?.length) {
    basis.push(`${reminders.length} upcoming reminders`);
    out.push(`\nREMINDERS:\n${reminders.map((r) => `${r.remind_at} ${r.title}`).join("\n")}`);
  }

  return { context: out.join("\n"), basis };
}

/** A date string N days before `today`, which is already YYYY-MM-DD. */
function isoDaysAgo(today: string, days: number): string {
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}
