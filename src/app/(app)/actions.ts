"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { todayIn } from "@/lib/date";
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

export async function removeDemoData() {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("remove_demo_data");
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true, removed: data as number };
}
