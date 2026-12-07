"use client";

import { useActionState, useState, useTransition } from "react";
import {
  addTask,
  addWater,
  deleteTask,
  logSteps,
  logWeight,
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

/* ------------------------------------------------------------------ weight */

export function WeightForm({ today, latestKg }: { today: string; latestKg: number | null }) {
  const [state, formAction, pending] = useAction(logWeight);
  return (
    <form action={formAction} className="space-y-2">
      <div className="flex items-end gap-2">
        <label className="flex-1 text-xs muted" htmlFor="weight_kg">
          Weight (kg)
          <input
            id="weight_kg"
            name="weight_kg"
            type="number"
            step="0.1"
            min="20"
            max="400"
            required
            defaultValue={latestKg ?? undefined}
            placeholder="e.g. 95.4"
            className="mt-1 w-full rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-sm"
          />
        </label>
        <input type="hidden" name="logged_on" value={today} />
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-[var(--navy)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-[var(--navy)]"
        >
          {pending ? "Saving" : "Log"}
        </button>
      </div>
      {state?.error ? <p className="text-xs text-[var(--warn)]">{state.error}</p> : null}
      {state?.ok ? <p className="text-xs text-[var(--good)]">Saved.</p> : null}
    </form>
  );
}

/* ------------------------------------------------------------------- tasks */

export function TaskForm() {
  const [state, formAction, pending] = useAction(addTask);
  return (
    <form action={formAction} className="flex gap-2">
      <input
        name="title"
        required
        maxLength={200}
        placeholder="Add a task for today"
        className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-sm"
      />
      <input type="hidden" name="module_key" value="core" />
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-medium disabled:opacity-50"
      >
        Add
      </button>
      {state?.error ? <p className="text-xs text-[var(--warn)]">{state.error}</p> : null}
    </form>
  );
}

export function TaskList({
  tasks,
}: {
  tasks: Array<{ id: string; title: string; moduleKey: string; done: boolean; timeBlock: string | null }>;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (tasks.length === 0) {
    return (
      <p className="text-sm muted">
        No tasks for today. Add the two or three things that actually have to happen.
      </p>
    );
  }
  return (
    <ul className="space-y-1.5">
      {tasks.map((t) => (
        <li key={t.id} className="flex items-center gap-3 rounded-lg px-1 py-1">
          <input
            type="checkbox"
            checked={t.done}
            disabled={pending}
            onChange={(e) => {
              const next = e.target.checked;
              start(() => {
                void (async () => {
                  const r = await toggleTask(t.id, next);
                  setError(r.ok ? null : (r.error ?? "Could not update that task."));
                })();
              });
            }}
            className="h-4 w-4 accent-[var(--good)]"
            aria-label={`Mark ${t.title} as done`}
          />
          <span className={`min-w-0 flex-1 truncate text-sm ${t.done ? "muted line-through" : ""}`}>
            {t.title}
          </span>
          {t.timeBlock ? <span className="text-xs muted">{t.timeBlock}</span> : null}
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(() => {
                void (async () => {
                  const r = await deleteTask(t.id);
                  setError(r.ok ? null : (r.error ?? "Could not remove that task."));
                })();
              })
            }
            className="text-xs muted hover:text-[var(--warn)]"
          >
            Remove
          </button>
        </li>
      ))}
      {error ? (
        <li>
          <p role="alert" className="text-xs text-[var(--warn)]">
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
            className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm hover:bg-black/5 disabled:opacity-50 dark:hover:bg-white/5"
          >
            +{ml} ml
          </button>
        ))}
      </div>
      {error ? <p className="text-xs text-[var(--warn)]">{error}</p> : null}
    </div>
  );
}

/* ------------------------------------------------------------------- steps */

export function StepsForm({ current }: { current: number }) {
  const [state, formAction, pending] = useAction(logSteps);
  return (
    <form action={formAction} className="flex items-end gap-2">
      <label className="flex-1 text-xs muted" htmlFor="steps">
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
          className="mt-1 w-full rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-sm"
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
          className="mt-1 w-full rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-sm"
        />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-medium disabled:opacity-50"
      >
        Save
      </button>
      {state?.error ? <p className="text-xs text-[var(--warn)]">{state.error}</p> : null}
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
          <label key={f.name} className="text-xs muted">
            {f.label}
            <input
              name={f.name}
              type={f.type ?? "text"}
              step={f.step}
              defaultValue={(profile[f.name] as string | number | null) ?? ""}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-sm"
            />
          </label>
        ))}
        <label className="text-xs muted">
          Sex
          <select
            name="sex"
            defaultValue={(profile.sex as string) ?? ""}
            className="mt-1 w-full rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-sm"
          >
            <option value="">Not set</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="other">Other</option>
          </select>
        </label>
      </div>
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-[var(--navy)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-[var(--navy)]"
      >
        {pending ? "Saving" : "Save profile"}
      </button>
      {state?.error ? <p className="text-sm text-[var(--warn)]">{state.error}</p> : null}
      {state?.ok ? <p className="text-sm text-[var(--good)]">Profile saved.</p> : null}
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
              disabled={pending}
              onClick={() =>
                start(() => {
                  void (async () => {
                    const r = await toggleModule(m.key, !on);
                    setError(r.ok ? null : (r.error ?? "Could not change that module."));
                  })();
                })
              }
              aria-pressed={on}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                on
                  ? "bg-[var(--good)]/15 text-[var(--good)]"
                  : "border border-[var(--border)] text-[var(--muted)]"
              }`}
            >
              {on ? "On" : "Off"}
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
