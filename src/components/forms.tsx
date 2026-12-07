"use client";

import { useActionState, useState, useTransition } from "react";
import {
  addTask,
  addWater,
  deleteTask,
  logFood,
  logSleep,
  logSteps,
  logWeight,
  logWorkout,
  saveProfile,
  toggleModule,
  toggleTask,
} from "@/app/(app)/actions";
import { MODULES, type ModuleKey } from "@/lib/modules";

type ActionState = { ok: boolean; error?: string } | null;

function useAction<T extends (fd: FormData) => Promise<{ ok: boolean; error?: string }>>(
  action: T,
) {
  return useActionState<ActionState, FormData>(
    async (_prev: ActionState, fd: FormData) => action(fd),
    null,
  );
}

/**
 * Every control on this page is used with a thumb, on a phone, in a hurry.
 * 44px is the smallest target iOS will reliably accept, so nothing interactive
 * is allowed to be smaller than that.
 */
const INPUT =
  "mt-1 w-full min-h-[44px] rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-base";
const BUTTON =
  "min-h-[44px] shrink-0 rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-medium transition hover:bg-black/5 disabled:opacity-50 dark:hover:bg-white/5";
const PRIMARY =
  "min-h-[44px] shrink-0 rounded-lg bg-[var(--navy)] px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50 dark:bg-white dark:text-[var(--navy)]";
const ERROR = "text-xs text-[var(--warn)]";
const SAVED = "text-xs text-[var(--good)]";

function Feedback({ state }: { state: ActionState }) {
  if (state?.error) {
    return (
      <p role="alert" className={ERROR}>
        {state.error}
      </p>
    );
  }
  if (state?.ok) {
    return (
      <p role="status" className={SAVED}>
        Saved.
      </p>
    );
  }
  return null;
}

/* ------------------------------------------------------------------ weight */

export function WeightForm({ today, latestKg }: { today: string; latestKg: number | null }) {
  const [state, formAction, pending] = useAction(logWeight);
  return (
    <form action={formAction} className="space-y-2">
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1 text-xs muted" htmlFor="weight_kg">
          Weight (kg)
          <input
            id="weight_kg"
            name="weight_kg"
            type="number"
            step="0.1"
            min="20"
            max="400"
            required
            placeholder={latestKg ? `last: ${latestKg.toFixed(1)}` : "e.g. 95.4"}
            className={INPUT}
          />
        </label>
        <input type="hidden" name="logged_on" value={today} />
        <button type="submit" disabled={pending} className={PRIMARY}>
          {pending ? "Saving" : "Log"}
        </button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

/* -------------------------------------------------------------------- food */

export function FoodForm() {
  const [state, formAction, pending] = useAction(logFood);
  return (
    <form action={formAction} className="mt-3 space-y-2">
      <div className="flex flex-wrap gap-2">
        <label className="min-w-0 flex-1 text-xs muted" htmlFor="food_name">
          Food
          <input
            id="food_name"
            name="name"
            required
            maxLength={120}
            placeholder="e.g. Chicken biryani"
            className={INPUT}
          />
        </label>
        <label className="w-36 text-xs muted" htmlFor="meal_category">
          Meal
          <select id="meal_category" name="meal_category" defaultValue="lunch" className={INPUT}>
            <option value="breakfast">Breakfast</option>
            <option value="lunch">Lunch</option>
            <option value="afternoon_snack">Afternoon snack</option>
            <option value="dinner">Dinner</option>
            <option value="snack">Snack</option>
          </select>
        </label>
      </div>
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1 text-xs muted" htmlFor="food_kcal">
          Calories
          <input
            id="food_kcal"
            name="kcal"
            type="number"
            min="0"
            max="5000"
            required
            placeholder="e.g. 620"
            className={INPUT}
          />
        </label>
        <label className="min-w-0 flex-1 text-xs muted" htmlFor="food_protein">
          Protein (g)
          <input
            id="food_protein"
            name="protein_g"
            type="number"
            min="0"
            max="400"
            placeholder="e.g. 38"
            className={INPUT}
          />
        </label>
        <button type="submit" disabled={pending} className={PRIMARY}>
          {pending ? "Adding" : "Add"}
        </button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

/* ------------------------------------------------------------------- sleep */

export function SleepForm({ bedtime, wakeTime }: { bedtime: string | null; wakeTime: string | null }) {
  const [state, formAction, pending] = useAction(logSleep);
  return (
    <form action={formAction} className="mt-3 space-y-2">
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1 text-xs muted" htmlFor="bedtime">
          Bedtime
          <input
            id="bedtime"
            name="bedtime"
            type="time"
            required
            defaultValue={bedtime ?? "23:00"}
            className={INPUT}
          />
        </label>
        <label className="min-w-0 flex-1 text-xs muted" htmlFor="wake_time">
          Wake time
          <input
            id="wake_time"
            name="wake_time"
            type="time"
            required
            defaultValue={wakeTime ?? "07:00"}
            className={INPUT}
          />
        </label>
      </div>
      <button type="submit" disabled={pending} className={PRIMARY}>
        {pending ? "Saving" : "Save sleep"}
      </button>
      <Feedback state={state} />
    </form>
  );
}

/* ----------------------------------------------------------------- workout */

export function WorkoutForm({ name, durationMin }: { name: string | null; durationMin: number | null }) {
  const [state, formAction, pending] = useAction(logWorkout);
  return (
    <form action={formAction} className="mt-3 space-y-2">
      <label className="block text-xs muted" htmlFor="workout_name">
        Session
        <input
          id="workout_name"
          name="name"
          required
          maxLength={120}
          defaultValue={name ?? ""}
          placeholder="e.g. Morning home training"
          className={INPUT}
        />
      </label>
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1 text-xs muted" htmlFor="workout_duration">
          Minutes
          <input
            id="workout_duration"
            name="duration_min"
            type="number"
            min="0"
            max="600"
            defaultValue={durationMin ?? undefined}
            placeholder="e.g. 35"
            className={INPUT}
          />
        </label>
        <label className="flex min-h-[44px] items-center gap-2 px-1 text-xs muted" htmlFor="workout_done">
          <input
            id="workout_done"
            name="completed"
            type="checkbox"
            defaultChecked
            className="h-5 w-5 accent-[var(--good)]"
          />
          Completed
        </label>
      </div>
      <button type="submit" disabled={pending} className={PRIMARY}>
        {pending ? "Saving" : "Save session"}
      </button>
      <Feedback state={state} />
    </form>
  );
}

/* ------------------------------------------------------------------- tasks */

export function TaskForm() {
  const [state, formAction, pending] = useAction(addTask);
  return (
    <form action={formAction} className="space-y-2">
      <div className="flex gap-2">
        <input
          name="title"
          required
          maxLength={200}
          aria-label="Add a task for today"
          placeholder="Add a task for today"
          className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-base"
        />
        <input type="hidden" name="module_key" value="core" />
        <button type="submit" disabled={pending} className={PRIMARY}>
          Add
        </button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function TaskList({
  tasks,
}: {
  tasks: Array<{ id: string; title: string; moduleKey: string; done: boolean; timeBlock: string | null }>;
}) {
  const [, start] = useTransition();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (tasks.length === 0) {
    return (
      <p className="text-sm muted">
        No tasks for today. Add the two or three things that actually have to happen.
      </p>
    );
  }
  return (
    <ul className="space-y-1">
      {tasks.map((t) => (
        <li key={t.id} className="flex items-center gap-1">
          <label className="flex min-h-[44px] min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg px-1">
            <input
              type="checkbox"
              checked={t.done}
              disabled={pendingId === t.id}
              onChange={(e) => {
                const next = e.target.checked;
                setPendingId(t.id);
                start(() => {
                  void (async () => {
                    const r = await toggleTask(t.id, next);
                    setError(r.ok ? null : (r.error ?? "Could not update that task."));
                    setPendingId(null);
                  })();
                });
              }}
              className="h-6 w-6 shrink-0 accent-[var(--good)]"
              aria-label={`Mark ${t.title} as done`}
            />
            <span className={`min-w-0 flex-1 truncate text-sm ${t.done ? "muted line-through" : ""}`}>
              {t.title}
            </span>
          </label>
          {t.timeBlock ? <span className="text-xs muted">{t.timeBlock}</span> : null}
          <button
            type="button"
            disabled={pendingId === t.id}
            onClick={() => {
              setPendingId(t.id);
              start(() => {
                void (async () => {
                  const r = await deleteTask(t.id);
                  setError(r.ok ? null : (r.error ?? "Could not remove that task."));
                  setPendingId(null);
                })();
              });
            }}
            className="min-h-[44px] shrink-0 px-2 text-xs muted hover:text-[var(--warn)]"
          >
            Remove
          </button>
        </li>
      ))}
      {error ? (
        <li>
          <p role="alert" className={ERROR}>
            {error}
          </p>
        </li>
      ) : null}
    </ul>
  );
}

/* ------------------------------------------------------------------- water */

export function WaterButtons() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const amounts = [250, 500, 750];
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {amounts.map((ml) => (
          <button
            key={ml}
            type="button"
            disabled={pending}
            onClick={() =>
              start(() => {
                void (async () => {
                  const r = await addWater(ml);
                  setError(r.ok ? null : (r.error ?? "Could not save"));
                })();
              })
            }
            className={BUTTON}
          >
            +{ml} ml
          </button>
        ))}
      </div>
      {error ? (
        <p role="alert" className={ERROR}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------- steps */

export function StepsForm({ current }: { current: number }) {
  const [state, formAction, pending] = useAction(logSteps);
  return (
    <form action={formAction} className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-[8rem] flex-1 text-xs muted" htmlFor="steps">
          Steps today
          <input
            id="steps"
            name="steps"
            type="number"
            min="0"
            max="200000"
            required
            defaultValue={current || undefined}
            placeholder="e.g. 6200"
            className={INPUT}
          />
        </label>
        <label className="w-28 text-xs muted" htmlFor="walk_minutes">
          Walk (min)
          <input
            id="walk_minutes"
            name="walk_minutes"
            type="number"
            min="0"
            max="600"
            placeholder="0"
            className={INPUT}
          />
        </label>
      </div>
      <button type="submit" disabled={pending} className={PRIMARY}>
        {pending ? "Saving" : "Save steps"}
      </button>
      <Feedback state={state} />
    </form>
  );
}

/* ----------------------------------------------------------------- profile */

export function ProfileForm({ profile }: { profile: Record<string, unknown> }) {
  const [state, formAction, pending] = useAction(saveProfile);
  const fields: Array<{ name: string; label: string; type?: string; step?: string }> = [
    { name: "display_name", label: "Name" },
    { name: "age", label: "Age", type: "number" },
    { name: "height_cm", label: "Height (cm)", type: "number", step: "0.1" },
    { name: "starting_weight_kg", label: "Starting weight (kg)", type: "number", step: "0.1" },
    { name: "target_weight_kg", label: "Target weight (kg)", type: "number", step: "0.1" },
    { name: "calorie_target", label: "Daily calories", type: "number" },
    { name: "protein_target_g", label: "Daily protein (g)", type: "number" },
    { name: "water_target_ml", label: "Water target (ml)", type: "number" },
    { name: "step_target", label: "Daily steps", type: "number" },
    { name: "sleep_target_hours", label: "Sleep target (hours)", type: "number", step: "0.5" },
    { name: "timezone", label: "Time zone" },
    { name: "currency", label: "Currency (3 letters)" },
  ];

  return (
    <form action={formAction} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map((f) => (
          <label key={f.name} className="text-xs muted" htmlFor={`profile_${f.name}`}>
            {f.label}
            <input
              id={`profile_${f.name}`}
              name={f.name}
              type={f.type ?? "text"}
              step={f.step}
              defaultValue={(profile[f.name] as string | number | null) ?? ""}
              className={INPUT}
            />
          </label>
        ))}
        <label className="text-xs muted" htmlFor="profile_sex">
          Sex
          <select
            id="profile_sex"
            name="sex"
            defaultValue={(profile.sex as string) ?? ""}
            className={INPUT}
          >
            <option value="">Not set</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="other">Other</option>
          </select>
        </label>
      </div>
      <button type="submit" disabled={pending} className={PRIMARY}>
        {pending ? "Saving" : "Save profile"}
      </button>
      <Feedback state={state} />
    </form>
  );
}

/* ----------------------------------------------------------------- modules */

export function ModuleToggles({ enabled }: { enabled: ModuleKey[] }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <ul className="divide-y divide-[var(--border)]">
      {MODULES.filter((m) => m.key !== "today").map((m) => {
        const on = enabled.includes(m.key);
        return (
          <li key={m.key} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{m.label}</p>
              <p className="text-xs muted">{m.blurb}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={on}
              aria-label={`${m.label} module`}
              disabled={pending}
              onClick={() =>
                start(() => {
                  void (async () => {
                    const r = await toggleModule(m.key, !on);
                    setError(r.ok ? null : (r.error ?? "Could not change that module."));
                  })();
                })
              }
              className="flex min-h-[44px] min-w-[64px] shrink-0 items-center justify-center"
            >
              <span
                className={`relative h-7 w-12 rounded-full transition ${
                  on ? "bg-[var(--good)]" : "bg-[var(--track)]"
                }`}
              >
                <span
                  className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${
                    on ? "left-5" : "left-0.5"
                  }`}
                />
              </span>
              <span className="ml-2 w-7 text-left text-xs muted">{on ? "On" : "Off"}</span>
            </button>
          </li>
        );
      })}
      {error ? (
        <li>
          <p role="alert" className="py-2 text-xs text-[var(--warn)]">
            {error}
          </p>
        </li>
      ) : null}
    </ul>
  );
}
