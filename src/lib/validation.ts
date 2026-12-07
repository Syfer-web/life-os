/**
 * Server-side input rules.
 *
 * Every rule here exists because a real failure was found: an empty optional
 * field used to be coerced to 0 and rejected, an unknown time zone used to
 * throw inside Intl and take the page down with it, and any string used to be
 * accepted as a module key.
 */

import { z } from "zod";
import { MODULES } from "@/lib/modules";

/**
 * A form field the user never filled in arrives as an empty string, not null.
 * Anything optional has to go through this before it reaches a schema, or
 * `z.coerce.number()` turns "" into 0 and the field fails its minimum.
 */
export function blankToUndefined(value: FormDataEntryValue | null): string | undefined {
  if (value === null || value === undefined) return undefined;
  const text = typeof value === "string" ? value.trim() : String(value);
  return text === "" ? undefined : text;
}

/**
 * The same, for a column that can hold NULL. A cleared field has to become
 * NULL, not "leave it alone", or clearing a value in Settings silently does
 * nothing.
 */
export function blankToNull(value: FormDataEntryValue | null): string | null {
  return blankToUndefined(value) ?? null;
}

const TIME_ZONES = new Set<string>(Intl.supportedValuesOf("timeZone"));
const CURRENCIES = new Set<string>(Intl.supportedValuesOf("currency"));

export function isValidTimeZone(value: string): boolean {
  return TIME_ZONES.has(value);
}

export function isValidCurrency(value: string): boolean {
  return CURRENCIES.has(value.toUpperCase());
}

export const timeZoneSchema = z
  .string()
  .refine(isValidTimeZone, "Choose a valid time zone, for example Europe/London.");

export const currencySchema = z
  .string()
  .length(3, "Use a three-letter currency code, for example GBP.")
  .refine(isValidCurrency, "That is not a recognised currency code.");

/** Modules a user can switch on and off. */
export const MODULE_KEYS: readonly string[] = MODULES.map((m) => m.key);

/** A task can belong to a module, or to no module at all. */
export const TASK_MODULE_KEYS: readonly string[] = ["core", ...MODULE_KEYS];

export const taskModuleSchema = z
  .string()
  .refine((v) => TASK_MODULE_KEYS.includes(v), "That is not a module in this app.");

export const moduleKeySchema = z
  .string()
  .refine((v) => MODULE_KEYS.includes(v), "That is not a module in this app.");

export const profileSchema = z.object({
  display_name: z.string().trim().max(120).nullable().optional(),
  age: z.coerce.number().int().min(1).max(129).nullable().optional(),
  sex: z.enum(["male", "female", "other"]).nullable().optional(),
  height_cm: z.coerce.number().min(50).max(260).nullable().optional(),
  starting_weight_kg: z.coerce.number().min(20).max(400).nullable().optional(),
  target_weight_kg: z.coerce.number().min(20).max(400).nullable().optional(),
  calorie_target: z.coerce.number().int().min(800).max(6000).nullable().optional(),
  protein_target_g: z.coerce.number().int().min(20).max(400).nullable().optional(),
  water_target_ml: z.coerce.number().int().min(200).max(10000).nullable().optional(),
  step_target: z.coerce.number().int().min(500).max(50000).nullable().optional(),
  sleep_target_hours: z.coerce.number().min(4).max(14).nullable().optional(),
  // These three columns are NOT NULL, so a blank means "leave it as it is".
  timezone: timeZoneSchema.optional(),
  currency: currencySchema.optional(),
  theme: z.enum(["light", "dark", "system"]).optional(),
});

export type ProfileInput = z.infer<typeof profileSchema>;

/** Columns that can be cleared: a blank field is written as NULL. */
const NULLABLE_PROFILE_FIELDS = [
  "display_name",
  "age",
  "sex",
  "height_cm",
  "starting_weight_kg",
  "target_weight_kg",
  "calorie_target",
  "protein_target_g",
  "water_target_ml",
  "step_target",
  "sleep_target_hours",
];

/** Columns that cannot be NULL: a blank field leaves the stored value alone. */
const REQUIRED_PROFILE_FIELDS = ["timezone", "currency", "theme"];

/**
 * The profile form always submits every field, so a blank one means the user
 * cleared it - not that the field was absent.
 */
export function profileInputFrom(formData: FormData): Record<string, string | null | undefined> {
  const out: Record<string, string | null | undefined> = {};
  for (const name of NULLABLE_PROFILE_FIELDS) out[name] = blankToNull(formData.get(name));
  for (const name of REQUIRED_PROFILE_FIELDS) out[name] = blankToUndefined(formData.get(name));
  return out;
}

export const MEAL_CATEGORIES = [
  "breakfast",
  "lunch",
  "afternoon_snack",
  "dinner",
  "snack",
] as const;

export const foodSchema = z.object({
  name: z.string().trim().min(1, "Give the food a name.").max(120),
  meal_category: z.enum(MEAL_CATEGORIES),
  kcal: z.coerce.number().min(0, "Calories cannot be negative.").max(5000),
  protein_g: z.coerce.number().min(0).max(400).optional().default(0),
  carbs_g: z.coerce.number().min(0).max(600).optional().default(0),
  fat_g: z.coerce.number().min(0).max(400).optional().default(0),
  fibre_g: z.coerce.number().min(0).max(200).optional().default(0),
});

const timeString = z
  .string()
  .regex(/^\d{1,2}:\d{2}(:\d{2})?$/, "Use a time like 23:10.");

export const sleepSchema = z.object({
  bedtime: timeString,
  wake_time: timeString,
  quality: z.coerce.number().int().min(1).max(5).optional(),
});

export const workoutSchema = z.object({
  name: z.string().trim().min(1, "Give the session a name.").max(120),
  duration_min: z.coerce.number().int().min(0).max(600).optional(),
  completed: z.coerce.boolean().optional().default(true),
});

export const stepsSchema = z.object({
  steps: z.coerce
    .number()
    .int("Steps must be a whole number.")
    .min(0, "Steps cannot be negative.")
    .max(200000, "That is more steps than a person walks in a year."),
  walk_minutes: z.coerce
    .number()
    .int("Minutes must be a whole number.")
    .min(0, "Minutes cannot be negative.")
    .max(1440, "A day has 1,440 minutes.")
    .optional()
    .default(0),
});
