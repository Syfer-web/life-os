"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { todayIn } from "@/lib/date";

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");
  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("id", user.id)
    .maybeSingle();
  return {
    supabase,
    user,
    timezone: (profile?.timezone as string) || "Europe/London",
    today: todayIn((profile?.timezone as string) || "Europe/London"),
  };
}

const weightSchema = z.object({
  weight_kg: z.coerce.number().min(20).max(400),
  logged_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function logWeight(formData: FormData) {
  const { supabase, user, today } = await requireUser();
  const parsed = weightSchema.safeParse({
    weight_kg: formData.get("weight_kg"),
    logged_on: formData.get("logged_on") || undefined,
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

  revalidatePath("/");
  return { ok: true };
}

const taskSchema = z.object({
  title: z.string().trim().min(1, "A task needs a title").max(200),
  module_key: z.string().default("core"),
  time_block: z.string().optional(),
});

export async function addTask(formData: FormData) {
  const { supabase, user, today } = await requireUser();
  const parsed = taskSchema.safeParse({
    title: formData.get("title"),
    module_key: formData.get("module_key") || "core",
    time_block: formData.get("time_block") || undefined,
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

  revalidatePath("/");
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
  revalidatePath("/");
  return { ok: true };
}

export async function deleteTask(id: string) {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("daily_tasks").delete().eq("id", id).eq("user_id", user.id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/");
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
  revalidatePath("/");
  return { ok: true };
}

export async function logSteps(formData: FormData) {
  const { supabase, user, today } = await requireUser();
  const steps = Number(formData.get("steps"));
  if (!Number.isFinite(steps) || steps < 0 || steps > 200000) {
    return { ok: false, error: "Enter a step count between 0 and 200,000." };
  }
  const walkMinutes = Number(formData.get("walk_minutes") ?? 0) || 0;

  const { error } = await supabase.from("step_entries").upsert(
    { user_id: user.id, logged_on: today, steps: Math.round(steps), walk_minutes: walkMinutes },
    { onConflict: "user_id,logged_on" },
  );
  if (error) return { ok: false, error: error.message };
  revalidatePath("/");
  return { ok: true };
}

const profileSchema = z.object({
  display_name: z.string().trim().max(120).optional(),
  age: z.coerce.number().int().min(1).max(129).optional(),
  sex: z.enum(["male", "female", "other"]).optional(),
  height_cm: z.coerce.number().min(50).max(260).optional(),
  starting_weight_kg: z.coerce.number().min(20).max(400).optional(),
  target_weight_kg: z.coerce.number().min(20).max(400).optional(),
  calorie_target: z.coerce.number().int().min(800).max(6000).optional(),
  protein_target_g: z.coerce.number().int().min(20).max(400).optional(),
  water_target_ml: z.coerce.number().int().min(200).max(10000).optional(),
  step_target: z.coerce.number().int().min(500).max(50000).optional(),
  sleep_target_hours: z.coerce.number().min(4).max(14).optional(),
  timezone: z.string().min(2).max(64).optional(),
  currency: z.string().length(3).optional(),
  theme: z.enum(["light", "dark", "system"]).optional(),
});

export async function saveProfile(formData: FormData) {
  const { supabase, user } = await requireUser();
  const raw = Object.fromEntries(formData.entries());
  const parsed = profileSchema.safeParse(raw);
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
  const { error } = await supabase
    .from("module_settings")
    .upsert(
      { user_id: user.id, module_key: moduleKey, enabled },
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
