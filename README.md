# LIFE OS

A personal life-management platform. One account, one database, ten modules
sharing a single dashboard — fitness is one of them, not the whole thing.

Live: https://life-os-pi-mauve.vercel.app

## What is built

The foundation and the central dashboard, not the finished modules:

- **Auth** — email and password, middleware that fails closed and remembers
  where the visitor was heading.
- **Module registry** — nine modules that can be switched on and off per user.
  The navigation and the dashboard follow the setting.
- **Today dashboard** — weight with a progress ring and a quick-log form,
  calories, protein, steps, water with quick-add, workout, sleep, a seven-habit
  completion score, today's tasks, and panels for finance, family, bills, goals,
  career and reminders.
- **Settings** — profile and targets, module toggles, full JSON export, and
  permanent account deletion behind a typed confirmation.
- **A daily briefing** built from the stored rows. It is rule-based, not AI, and
  says so. The assistant module takes it over later.

Every module route exists and reads its own tables. The screens that fill them
are the next step.

## Architecture

- **Next.js 16** (App Router, TypeScript, Tailwind 4), server actions for writes.
- **Supabase** (Postgres 17). 56 tables, row-level security on every one. Each
  personal table has a single own-rows policy; the two reference tables
  (`foods`, `exercises`) are readable by any signed-in user and writable by
  nobody.
- A signup trigger creates the profile row and the nine module rows.
- Every personal table carries `is_demo`, and `remove_demo_data()` deletes the
  caller's demo rows in one call.
- Dates are the user's local dates (`profiles.timezone`), computed in
  `src/lib/date.ts`.

## Data

Nothing is seeded with personal data. A section with no rows says so and
explains how to start.

`supabase/seed/` holds the two reference libraries: 161 foods (per 100 g, with
raw, cooked and as-sold states) and 43 exercises (home equipment, with a
bodyweight alternative wherever equipment is named). The `source` column on
every food says where the value came from — a cited table, or an explicit
recipe or label estimate. `exercises.demo_url` is NULL on every row because no
video URL has been verified.

## Running it

    npm install
    cp .env.example .env.local     # then fill in your Supabase values
    npm run dev

Apply `supabase/migrations/0001_life_os.sql` to a fresh Supabase project, then
the two files in `supabase/seed/`.
