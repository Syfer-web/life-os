"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  blankToUndefined,
  foodSchema,
  moduleKeySchema,
  profileInputFrom,
  profileSchema,
  sleepSchema,
  stepsSchema,
  taskModuleSchema,
  workoutSchema,
} from "@/lib/validation";
import { sleepDurationMinutes } from "@/lib/health";
import { moduleOfTable, viewForTable } from "@/lib/module-views";
import { foodProposalSchema } from "@/lib/ai";
import { nextDueDate, todayIn, zonedToUtc } from "@/lib/date";
import { answerQuestion } from "@/lib/assistant";
import { getTodayData } from "@/lib/dashboard";

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // A session that expired mid-use has to send the person back to sign in;
  // throwing here shows a raw error inside whichever form they were using.
  if (!user) redirect("/login");
  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("id", user.id)
    .maybeSingle();
  const timezone = (profile?.timezone as string) || "Europe/London";
  return { supabase, user, timezone, today: todayIn(timezone) };
}

const weightSchema = z.object({
  weight_kg: z.coerce.number().min(20).max(400),
  logged_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function logWeight(formData: FormData) {
  const { supabase, user, today } = await requireUser();
  const parsed = weightSchema.safeParse({
    weight_kg: formData.get("weight_kg"),
    logged_on: blankToUndefined(formData.get("logged_on")),
  });
  if (!parsed.success) {
    return { ok: false, error: "Enter a weight between 20 and 400 kg." };
  }

  const { error } = await supabase.from("weight_entries").upsert(
    {
      user_id: user.id,
      logged_on: parsed.data.logged_on ?? today,
      weight_kg: parsed.data.weight_kg,
    },
    { onConflict: "user_id,logged_on" },
  );
  if (error) return { ok: false, error: error.message };

  revalidatePath("/today");
  return { ok: true };
}

const taskSchema = z.object({
  title: z.string().trim().min(1, "A task needs a title").max(200),
  module_key: taskModuleSchema.default("core"),
  time_block: z.string().optional(),
});

export async function addTask(formData: FormData) {
  const { supabase, user, today } = await requireUser();
  const parsed = taskSchema.safeParse({
    title: formData.get("title"),
    module_key: blankToUndefined(formData.get("module_key")) ?? "core",
    time_block: blankToUndefined(formData.get("time_block")),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid task" };
  }

  const { error } = await supabase.from("daily_tasks").insert({
    user_id: user.id,
    task_date: today,
    title: parsed.data.title,
    module_key: parsed.data.module_key,
    time_block: parsed.data.time_block ?? null,
  });
  if (error) return { ok: false, error: error.message };

  revalidatePath("/today");
  return { ok: true };
}

export async function toggleTask(id: string, done: boolean) {
  const { supabase, user } = await requireUser();
  const { error } = await supabase
    .from("daily_tasks")
    .update({ done, done_at: done ? new Date().toISOString() : null })
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/today");
  return { ok: true };
}

export async function deleteTask(id: string) {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("daily_tasks").delete().eq("id", id).eq("user_id", user.id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/today");
  return { ok: true };
}

export async function addWater(amountMl: number) {
  const { supabase, user, today } = await requireUser();
  if (!Number.isFinite(amountMl) || amountMl <= 0 || amountMl > 5000) {
    return { ok: false, error: "That is not a sensible amount of water." };
  }
  const { error } = await supabase.from("water_entries").insert({
    user_id: user.id,
    logged_on: today,
    amount_ml: Math.round(amountMl),
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/today");
  return { ok: true };
}

export async function logSteps(formData: FormData) {
  const { supabase, user, today } = await requireUser();
  const parsed = stepsSchema.safeParse({
    steps: formData.get("steps"),
    walk_minutes: blankToUndefined(formData.get("walk_minutes")) ?? 0,
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the values and try again." };
  }

  const { error } = await supabase.from("step_entries").upsert(
    {
      user_id: user.id,
      logged_on: today,
      steps: parsed.data.steps,
      walk_minutes: parsed.data.walk_minutes,
    },
    { onConflict: "user_id,logged_on" },
  );
  if (error) return { ok: false, error: error.message };
  revalidatePath("/today");
  return { ok: true };
}

export async function logFood(formData: FormData) {
  const { supabase, user, today } = await requireUser();
  const parsed = foodSchema.safeParse({
    name: formData.get("name"),
    meal_category: formData.get("meal_category"),
    kcal: formData.get("kcal"),
    protein_g: blankToUndefined(formData.get("protein_g")) ?? 0,
    carbs_g: blankToUndefined(formData.get("carbs_g")) ?? 0,
    fat_g: blankToUndefined(formData.get("fat_g")) ?? 0,
    fibre_g: blankToUndefined(formData.get("fibre_g")) ?? 0,
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the values and try again." };
  }

  const { error } = await supabase.from("food_diary_entries").insert({
    user_id: user.id,
    logged_on: today,
    meal_category: parsed.data.meal_category,
    name: parsed.data.name,
    quantity: 1,
    unit: "portion",
    kcal: parsed.data.kcal,
    protein_g: parsed.data.protein_g,
    carbs_g: parsed.data.carbs_g,
    fat_g: parsed.data.fat_g,
    fibre_g: parsed.data.fibre_g,
    // The numbers were typed in rather than read from a food database.
    is_estimate: true,
    estimate_source: "quick log",
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/today");
  return { ok: true };
}

export async function logSleep(formData: FormData) {
  const { supabase, user, today } = await requireUser();
  const parsed = sleepSchema.safeParse({
    bedtime: formData.get("bedtime"),
    wake_time: formData.get("wake_time"),
    quality: blankToUndefined(formData.get("quality")),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the times and try again." };
  }

  const { error } = await supabase.from("sleep_entries").upsert(
    {
      user_id: user.id,
      slept_on: today,
      bedtime: parsed.data.bedtime,
      wake_time: parsed.data.wake_time,
      duration_min: sleepDurationMinutes(parsed.data.bedtime, parsed.data.wake_time),
      quality: parsed.data.quality ?? null,
    },
    { onConflict: "user_id,slept_on" },
  );
  if (error) return { ok: false, error: error.message };
  revalidatePath("/today");
  return { ok: true };
}

export async function logWorkout(formData: FormData) {
  const { supabase, user, today } = await requireUser();
  const parsed = workoutSchema.safeParse({
    name: formData.get("name"),
    duration_min: blankToUndefined(formData.get("duration_min")),
    completed: formData.get("completed") === "on",
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the values and try again." };
  }

  // One session per day: update the one already logged rather than adding a
  // second, which would make the dashboard's single-session read ambiguous.
  const { data: existing } = await supabase
    .from("workout_sessions")
    .select("id")
    .eq("user_id", user.id)
    .eq("session_date", today)
    .maybeSingle();

  const row = {
    user_id: user.id,
    session_date: today,
    name: parsed.data.name,
    duration_min: parsed.data.duration_min ?? null,
    completed: parsed.data.completed,
  };

  const { error } = existing
    ? await supabase.from("workout_sessions").update(row).eq("id", existing.id).eq("user_id", user.id)
    : await supabase.from("workout_sessions").insert(row);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/today");
  return { ok: true };
}

/**
 * Add a row to any table a module page exposes.
 *
 * The table name comes from the form, so it is checked against the view
 * registry rather than trusted: a table that is not listed here cannot be
 * written to from the browser at all. Every field is coerced and checked
 * against the same registry before the insert.
 */
export async function addRecord(formData: FormData) {
  const { supabase, user } = await requireUser();
  const table = String(formData.get("table") ?? "");
  const view = viewForTable(table);
  const moduleKey = moduleOfTable(table);

  if (!view || !moduleKey || !view.fields) {
    return { ok: false, error: "That table cannot be added to from here." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("id", user.id)
    .maybeSingle();
  const timezone = (profile?.timezone as string) || "Europe/London";

  const row: Record<string, unknown> = { user_id: user.id };
  for (const field of view.fields) {
    const raw = formData.get(field.key);
    const text = typeof raw === "string" ? raw.trim() : "";

    if (field.type === "checkbox") {
      row[field.key] = raw === "on" || raw === "true";
      continue;
    }

    if (text === "") {
      if (field.required) return { ok: false, error: `${field.label} is required.` };
      continue;
    }

    switch (field.type) {
      case "number":
      case "money": {
        const value = Number(text);
        if (!Number.isFinite(value)) return { ok: false, error: `${field.label} must be a number.` };
        row[field.key] = value;
        break;
      }
      case "select": {
        if (field.options && !field.options.includes(text)) {
          return { ok: false, error: `${field.label} is not one of the allowed values.` };
        }
        row[field.key] = text;
        break;
      }
      case "datetime": {
        const instant = zonedToUtc(text, timezone);
        if (!instant) return { ok: false, error: `${field.label} must be a date and time.` };
        row[field.key] = instant;
        break;
      }
      case "date":
      case "time": {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(text) && !/^\d{1,2}:\d{2}$/.test(text)) {
          return { ok: false, error: `${field.label} is not a valid value.` };
        }
        row[field.key] = text;
        break;
      }
      default:
        row[field.key] = text;
    }
  }

  // A calorie range is stored as a pair, and the table refuses half of one.
  // Say that plainly instead of letting the CHECK constraint text through.
  if (table === "weight_entries") {
    const lo = row.kcal_min;
    const hi = row.kcal_max;
    if ((lo == null) !== (hi == null)) {
      return { ok: false, error: "Give both calorie figures, or leave both empty." };
    }
    if (lo != null && hi != null && Number(hi) < Number(lo)) {
      return { ok: false, error: "The high calorie figure cannot be below the low one." };
    }
  }

  const query = view.upsertOn
    ? supabase.from(table).upsert(row, { onConflict: view.upsertOn.join(",") })
    : supabase.from(table).insert(row);

  const { error } = await query;
  if (error) return { ok: false, error: error.message };
  revalidatePath(`/${moduleKey}`);
  revalidatePath("/today");
  return { ok: true };
}

/**
 * Change a row the signed-in person owns.
 *
 * The same field rules as adding, and the same ownership filter on the
 * update, so an id belonging to someone else cannot be written to.
 */
export async function updateRecord(formData: FormData) {
  const { supabase, user } = await requireUser();
  const table = String(formData.get("table") ?? "");
  const id = String(formData.get("id") ?? "");
  const view = viewForTable(table);
  const moduleKey = moduleOfTable(table);

  if (!view || !moduleKey || !view.fields || !id) {
    return { ok: false, error: "That record cannot be edited from here." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("id", user.id)
    .maybeSingle();
  const timezone = (profile?.timezone as string) || "Europe/London";

  const row: Record<string, unknown> = {};
  for (const field of view.fields) {
    const raw = formData.get(field.key);
    const text = typeof raw === "string" ? raw.trim() : "";

    if (field.type === "checkbox") {
      row[field.key] = raw === "on" || raw === "true";
      continue;
    }
    if (text === "") {
      if (field.required) return { ok: false, error: `${field.label} is required.` };
      row[field.key] = null;
      continue;
    }

    switch (field.type) {
      case "number":
      case "money": {
        const value = Number(text);
        if (!Number.isFinite(value)) return { ok: false, error: `${field.label} must be a number.` };
        row[field.key] = value;
        break;
      }
      case "select": {
        if (field.options && !field.options.includes(text)) {
          return { ok: false, error: `${field.label} is not one of the allowed values.` };
        }
        row[field.key] = text;
        break;
      }
      case "datetime": {
        const instant = zonedToUtc(text, timezone);
        if (!instant) return { ok: false, error: `${field.label} must be a date and time.` };
        row[field.key] = instant;
        break;
      }
      default:
        row[field.key] = text;
    }
  }

  // Same pair rule as adding, so an edit cannot leave half a calorie range.
  if (table === "weight_entries") {
    const lo = row.kcal_min;
    const hi = row.kcal_max;
    if ((lo == null) !== (hi == null)) {
      return { ok: false, error: "Give both calorie figures, or leave both empty." };
    }
    if (lo != null && hi != null && Number(hi) < Number(lo)) {
      return { ok: false, error: "The high calorie figure cannot be below the low one." };
    }
  }

  const { error } = await supabase
    .from(table)
    .update(row)
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: error.message };
  revalidatePath(`/${moduleKey}`);
  revalidatePath("/today");
  return { ok: true };
}

/**
 * Mark a bill as paid and roll its date forward.
 *
 * Without this a bill's stored date never moved, so a paid bill stayed "due"
 * until it was edited by hand.
 */
export async function markBillPaid(formData: FormData) {
  const { supabase, user } = await requireUser();
  const table = String(formData.get("table") ?? "");
  const id = String(formData.get("id") ?? "");

  if (!["bills", "home_bills"].includes(table) || !id) {
    return { ok: false, error: "Only bills can be marked paid." };
  }

  const { data: bill } = await supabase
    .from(table)
    .select("id, name, next_due_on, frequency")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!bill) return { ok: false, error: "That bill could not be found." };

  const frequency = (bill.frequency as string) || "monthly";
  const current = (bill.next_due_on as string) || todayIn("Europe/London");
  const next = nextDueDate(current, frequency);

  const { error } = await supabase
    .from(table)
    .update({ next_due_on: next })
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/finance");
  revalidatePath("/home");
  revalidatePath("/today");
  return {
    ok: true,
    next: next ?? "never again",
    name: bill.name as string,
  };
}

/** Remove a row the signed-in person owns. */
export async function deleteRecord(formData: FormData) {
  const { supabase, user } = await requireUser();
  const table = String(formData.get("table") ?? "");
  const id = String(formData.get("id") ?? "");
  const view = viewForTable(table);
  const moduleKey = moduleOfTable(table);

  // A shared reference table belongs to nobody: the row offers no controls, and
  // the ownership filter below would fail on a column it does not have.
  if (!view || !moduleKey || !id || view.shared) {
    return { ok: false, error: "That record cannot be removed from here." };
  }

  const { error } = await supabase.from(table).delete().eq("id", id).eq("user_id", user.id);
  if (error) return { ok: false, error: error.message };
  revalidatePath(`/${moduleKey}`);
  revalidatePath("/today");
  return { ok: true };
}

/**
 * Ask a question and store both sides of the exchange.
 *
 * The answer is calculated from the person's own rows, so it can be wrong only
 * if the data or the calculation is wrong - never because a model guessed.
 */
export async function askAssistant(formData: FormData) {
  const { supabase, user } = await requireUser();
  // A suggestion chip and the text box are two different fields, so a chip
  // cannot be overridden by whatever happens to be in the box.
  const suggestion = String(formData.get("suggestion") ?? "").trim();
  const question = suggestion || String(formData.get("question") ?? "").trim();
  if (!question) return { ok: false, error: "Type a question first." };

  const data = await getTodayData();
  if (!data) return { ok: false, error: "Could not read your data." };

  const answer = answerQuestion(question, data);

  const { error } = await supabase.from("assistant_messages").insert([
    { user_id: user.id, role: "user", content: question },
    {
      user_id: user.id,
      role: "assistant",
      content: answer.text,
      module_scope: answer.matched ? "data" : "unsupported",
      context_snapshot: { basis: answer.basis, asked_on: data.today },
    },
  ]);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/assistant");
  return { ok: true };
}

export async function saveProfile(formData: FormData) {
  const { supabase, user } = await requireUser();
  const parsed = profileSchema.safeParse(profileInputFrom(formData));
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the values and try again." };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq("id", user.id);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function toggleModule(moduleKey: string, enabled: boolean) {
  const { supabase, user } = await requireUser();
  const key = moduleKeySchema.safeParse(moduleKey);
  if (!key.success) {
    return { ok: false, error: key.error.issues[0]?.message ?? "Unknown module" };
  }
  const { error } = await supabase
    .from("module_settings")
    .upsert(
      { user_id: user.id, module_key: key.data, enabled },
      { onConflict: "user_id,module_key" },
    );
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Save a set of proposed food entries.
 *
 * The model proposes; this validates and writes. Every entry is checked
 * against the same bounds the proposal schema uses before anything reaches
 * the table, and the whole set is written in one insert so a note about a
 * whole day lands as a whole day rather than in pieces.
 *
 * The rows are marked as estimates with their source, because a figure looked
 * up on the web is an estimate and the owner should be able to see that later.
 */
export async function addFoodEntries(entries: unknown) {
  const { supabase, user } = await requireUser();
  const parsed = foodProposalSchema.safeParse({ entries });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Those entries could not be saved. Check the amounts.",
    };
  }

  const rows = parsed.data.entries.map((e) => ({
    user_id: user.id,
    logged_on: e.logged_on,
    meal_category: e.meal_category,
    name: e.name,
    quantity: e.quantity,
    unit: e.unit,
    kcal: e.kcal,
    protein_g: e.protein_g,
    carbs_g: e.carbs_g,
    fat_g: e.fat_g,
    note: e.note,
    is_estimate: true,
    estimate_source: "ai assistant",
  }));

  const { error } = await supabase.from("food_diary_entries").insert(rows);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/today");
  revalidatePath("/fitness");
  return { ok: true, saved: rows.length };
}

export async function removeDemoData() {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("remove_demo_data");
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true, removed: data as number };
}
