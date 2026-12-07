-- ============================================================================
-- LIFE OS — schema 0001
--
-- Modular personal life platform. Every module owns its own tables; all of
-- them hang off the same authenticated user and the same RLS rule.
--
-- DESIGN RULES
--   1. Every personal table carries user_id (uuid, auth.uid()) and has RLS
--      enabled with a single "own rows" policy. There is no service-role
--      read path in the app.
--   2. Reference data (foods, exercises) is global and read-only to users.
--   3. Money is numeric(12,2). Weight is numeric(6,2). Daily logs use `date`,
--      which the app fills from the USER'S local time zone, never from
--      now() at the server.
--   4. Nothing here inserts personal data. Demo rows, if any are ever added,
--      carry is_demo = true and can be removed with public.remove_demo_data().
-- ============================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- helpers
-- ---------------------------------------------------------------------------
create or replace function public.tg_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- CORE
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id                     uuid primary key references auth.users(id) on delete cascade,
  display_name           text,
  age                    integer check (age is null or (age > 0 and age < 130)),
  sex                    text check (sex is null or sex in ('male','female','other')),
  height_cm              numeric(5,1) check (height_cm is null or (height_cm > 50 and height_cm < 260)),
  starting_weight_kg     numeric(6,2),
  target_weight_kg       numeric(6,2),
  timezone               text not null default 'Europe/London',
  units_weight           text not null default 'kg' check (units_weight in ('kg','lb')),
  units_length           text not null default 'cm' check (units_length in ('cm','ft')),
  units_volume           text not null default 'ml' check (units_volume in ('ml','l')),
  currency               text not null default 'GBP',
  theme                  text not null default 'system' check (theme in ('light','dark','system')),
  -- nutrition targets (estimates, editable, recalibrated from real trends)
  calorie_target         integer default 2000,
  protein_target_g       integer default 160,
  fat_target_min_g       integer default 60,
  fat_target_max_g       integer default 75,
  fibre_target_min_g     integer default 25,
  fibre_target_max_g     integer default 35,
  water_target_ml        integer default 2500,
  -- activity / sleep
  activity_level         text default 'sedentary',
  step_target            integer default 6000,
  sleep_target_hours     numeric(4,1) default 8,
  wake_time              time default '07:00',
  bed_time               time default '23:00',
  -- preferences
  food_preference        text,
  food_style             text,
  eating_pattern         text,
  training_time          text,
  exercise_location      text,
  equipment_available    text,
  dietary_restrictions   text,
  workout_preferences    text,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

create table if not exists public.module_settings (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  module_key  text not null,
  enabled     boolean not null default true,
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, module_key)
);

create table if not exists public.daily_tasks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  task_date   date not null,
  title       text not null,
  module_key  text not null default 'core',
  time_block  text,
  is_shared   boolean not null default false,
  done        boolean not null default false,
  done_at     timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.reminders (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title         text not null,
  module_key    text not null default 'core',
  remind_at     timestamptz not null,
  recurrence    text,
  is_shared     boolean not null default false,
  completed_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- MODULE 3 — HEALTH AND FITNESS
-- ---------------------------------------------------------------------------
create table if not exists public.weight_entries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  logged_on   date not null,
  weight_kg   numeric(6,2) not null check (weight_kg > 20 and weight_kg < 400),
  note        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, logged_on)
);

create table if not exists public.foods (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  category       text not null,
  cuisine        text,
  per_100g_kcal  numeric(7,1) not null,
  per_100g_protein numeric(6,1) not null default 0,
  per_100g_carbs numeric(6,1) not null default 0,
  per_100g_fat   numeric(6,1) not null default 0,
  per_100g_fibre numeric(6,1) not null default 0,
  state          text not null default 'cooked' check (state in ('cooked','raw','as_sold')),
  default_unit   text not null default 'g',
  typical_serving_g numeric(7,1),
  is_mixed_dish  boolean not null default false,
  source         text,
  created_at     timestamptz not null default now(),
  unique (name, state)
);

create table if not exists public.food_diary_entries (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  logged_on     date not null,
  logged_at     timestamptz not null default now(),
  meal_category text not null check (meal_category in ('breakfast','lunch','afternoon_snack','dinner','snack')),
  food_id       uuid references public.foods(id) on delete set null,
  name          text not null,
  quantity      numeric(8,2) not null check (quantity > 0),
  unit          text not null default 'g',
  kcal          numeric(7,1) not null default 0,
  protein_g     numeric(6,1) not null default 0,
  carbs_g       numeric(6,1) not null default 0,
  fat_g         numeric(6,1) not null default 0,
  fibre_g       numeric(6,1) not null default 0,
  is_estimate   boolean not null default false,
  estimate_source text,
  note          text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.saved_meals (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null,
  meal_category text not null default 'breakfast',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.saved_meal_items (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  saved_meal_id uuid not null references public.saved_meals(id) on delete cascade,
  food_id       uuid references public.foods(id) on delete set null,
  name          text not null,
  quantity      numeric(8,2) not null check (quantity > 0),
  unit          text not null default 'g',
  kcal          numeric(7,1) not null default 0,
  protein_g     numeric(6,1) not null default 0,
  carbs_g       numeric(6,1) not null default 0,
  fat_g         numeric(6,1) not null default 0,
  fibre_g       numeric(6,1) not null default 0,
  created_at    timestamptz not null default now()
);

create table if not exists public.exercises (
  id                uuid primary key default gen_random_uuid(),
  name              text not null unique,
  movement_pattern  text,
  primary_muscles   text,
  secondary_muscles text,
  equipment         text,
  bodyweight_alternative text,
  instructions      text,
  demo_url          text,
  created_at        timestamptz not null default now()
);

create table if not exists public.workout_plan_days (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  weekday       smallint not null check (weekday between 0 and 6),
  label         text not null,
  focus         text,
  is_rest_day   boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (user_id, weekday)
);

create table if not exists public.workout_sessions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  session_date  date not null,
  plan_day_id   uuid references public.workout_plan_days(id) on delete set null,
  name          text not null,
  duration_min  integer,
  completed     boolean not null default false,
  rpe           smallint check (rpe is null or (rpe between 1 and 10)),
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.exercise_performance (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  session_id    uuid not null references public.workout_sessions(id) on delete cascade,
  exercise_id   uuid references public.exercises(id) on delete set null,
  exercise_name text not null,
  set_number    smallint not null default 1,
  reps          integer,
  weight_kg     numeric(6,2),
  duration_sec  integer,
  difficulty    smallint check (difficulty is null or (difficulty between 1 and 10)),
  pain_reported boolean not null default false,
  notes         text,
  created_at    timestamptz not null default now()
);

create table if not exists public.step_entries (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  logged_on      date not null,
  steps          integer not null default 0 check (steps >= 0),
  walk_minutes   integer not null default 0,
  distance_km    numeric(6,2),
  active_minutes integer not null default 0,
  cardio_sessions integer not null default 0,
  note           text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (user_id, logged_on)
);

create table if not exists public.water_entries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  logged_on   date not null,
  amount_ml   integer not null check (amount_ml > 0),
  logged_at   timestamptz not null default now(),
  created_at  timestamptz not null default now()
);

create table if not exists public.sleep_entries (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  slept_on      date not null,
  bedtime       time,
  wake_time     time,
  duration_min  integer,
  quality       smallint check (quality is null or (quality between 1 and 5)),
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (user_id, slept_on)
);

create table if not exists public.body_measurements (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  measured_on date not null,
  waist_cm    numeric(5,1),
  chest_cm    numeric(5,1),
  hips_cm     numeric(5,1),
  arms_cm     numeric(5,1),
  thighs_cm   numeric(5,1),
  neck_cm     numeric(5,1),
  note        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, measured_on)
);

create table if not exists public.progress_photos (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  taken_on     date not null,
  pose         text not null check (pose in ('front','side','back')),
  storage_path text not null,
  note         text,
  created_at   timestamptz not null default now()
);

create table if not exists public.weight_milestones (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  target_kg    numeric(6,2) not null,
  label        text,
  reached_on   date,
  created_at   timestamptz not null default now(),
  unique (user_id, target_kg)
);

create table if not exists public.coach_messages (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  role        text not null check (role in ('user','assistant','system')),
  content     text not null,
  context_snapshot jsonb,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- MODULE 1 — FINANCIAL COMMAND CENTRE
-- ---------------------------------------------------------------------------
create table if not exists public.finance_accounts (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name          text not null,
  account_type  text not null check (account_type in ('current','savings','credit_card','loan','cash','investment','pension')),
  institution   text,
  balance       numeric(12,2) not null default 0,
  credit_limit  numeric(12,2),
  apr           numeric(5,2),
  currency      text not null default 'GBP',
  is_asset      boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.income_entries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  received_on date not null,
  amount      numeric(12,2) not null check (amount >= 0),
  category    text not null default 'salary' check (category in ('salary','bonus','freelance','dividend','gift','refund','other')),
  source      text,
  note        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.expense_entries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  spent_on    date not null,
  amount      numeric(12,2) not null check (amount >= 0),
  category    text not null,
  merchant    text,
  is_fixed    boolean not null default false,
  module_key  text not null default 'finance',
  note        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.bills (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name          text not null,
  module_key    text not null default 'finance',
  category      text,
  amount        numeric(12,2) not null check (amount >= 0),
  due_day       smallint check (due_day is null or (due_day between 1 and 31)),
  frequency     text not null default 'monthly' check (frequency in ('weekly','monthly','quarterly','annual','one_off')),
  is_subscription boolean not null default false,
  autopay       boolean not null default false,
  next_due_on   date,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.debts (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  creditor        text not null,
  debt_type       text not null default 'credit_card' check (debt_type in ('credit_card','loan','overdraft','bnpl','other')),
  balance         numeric(12,2) not null check (balance >= 0),
  apr             numeric(5,2) not null default 0 check (apr >= 0),
  minimum_payment numeric(12,2) not null default 0,
  actual_payment  numeric(12,2),
  opened_on       date,
  target_payoff   date,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists public.debt_payments (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  debt_id        uuid not null references public.debts(id) on delete cascade,
  paid_on        date not null,
  amount         numeric(12,2) not null check (amount > 0),
  interest_paid  numeric(12,2) not null default 0,
  note           text,
  created_at     timestamptz not null default now()
);

create table if not exists public.savings_goals (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name          text not null,
  category      text not null default 'emergency',
  target_amount numeric(12,2) not null check (target_amount > 0),
  current_amount numeric(12,2) not null default 0,
  target_date   date,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.budgets (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  budget_month date not null,
  category     text not null,
  amount       numeric(12,2) not null check (amount >= 0),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, budget_month, category)
);

create table if not exists public.finance_scenarios (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name         text not null,
  assumptions  jsonb not null default '{}'::jsonb,
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- MODULE 2 — FAMILY
-- ---------------------------------------------------------------------------
create table if not exists public.family_members (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name          text not null,
  relationship  text,
  birth_date    date,
  is_child      boolean not null default false,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.family_events (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title         text not null,
  category      text not null default 'appointment',
  starts_at     timestamptz not null,
  ends_at       timestamptz,
  location      text,
  is_shared     boolean not null default true,
  member_ids    uuid[] not null default '{}',
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.family_tasks (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title         text not null,
  assignee_id   uuid references public.family_members(id) on delete set null,
  due_on        date,
  is_shared     boolean not null default true,
  status        text not null default 'open' check (status in ('open','done')),
  recurrence    text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.shopping_list_items (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  list_name     text not null default 'Household',
  item          text not null,
  quantity      text,
  is_shared     boolean not null default true,
  checked       boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.childcare_arrangements (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  child_id      uuid references public.family_members(id) on delete cascade,
  provider      text not null,
  arrangement   text,
  days_of_week  smallint[],
  cost_monthly  numeric(12,2),
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.school_records (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  child_id      uuid references public.family_members(id) on delete cascade,
  name          text not null,
  type          text not null default 'school' check (type in ('school','nursery','childminder','club')),
  contact       text,
  term_dates    text,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- MODULE 4 — CAREER
-- ---------------------------------------------------------------------------
create table if not exists public.employment_records (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  employer      text not null,
  role          text not null,
  started_on    date,
  ended_on      date,
  salary        numeric(12,2),
  currency      text not null default 'GBP',
  bonus         numeric(12,2),
  is_current    boolean not null default true,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.salary_history (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  effective_on  date not null,
  amount        numeric(12,2) not null check (amount >= 0),
  bonus         numeric(12,2),
  role          text,
  created_at    timestamptz not null default now()
);

create table if not exists public.job_applications (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  company        text not null,
  role           text not null,
  location       text,
  salary         numeric(12,2),
  applied_on     date,
  status         text not null default 'applied' check (status in ('saved','applied','screening','interview','offer','rejected','withdrawn')),
  contact        text,
  url            text,
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists public.interview_prep (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  application_id uuid references public.job_applications(id) on delete cascade,
  question       text not null,
  answer         text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists public.work_projects (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name         text not null,
  status       text not null default 'active' check (status in ('planned','active','blocked','done')),
  due_on       date,
  priority     text default 'medium',
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.performance_reviews (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  review_date  date not null,
  summary      text,
  rating       text,
  actions      text,
  created_at   timestamptz not null default now()
);

create table if not exists public.networking_contacts (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name           text not null,
  company        text,
  role           text,
  contact        text,
  last_contacted date,
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- MODULE 5 — HOME AND PERSONAL ADMIN
-- ---------------------------------------------------------------------------
create table if not exists public.home_bills (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name          text not null,
  category      text not null default 'utility' check (category in ('rent','mortgage','utility','insurance','council','subscription','other')),
  amount        numeric(12,2) not null check (amount >= 0),
  due_day       smallint check (due_day is null or (due_day between 1 and 31)),
  frequency     text not null default 'monthly',
  autopay       boolean not null default false,
  provider      text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.vehicles (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  make          text not null,
  model         text,
  registration  text,
  mot_due_on    date,
  service_due_on date,
  insurance_due_on date,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.vehicle_expenses (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  vehicle_id  uuid references public.vehicles(id) on delete cascade,
  spent_on    date not null,
  amount      numeric(12,2) not null check (amount >= 0),
  category    text not null default 'fuel' check (category in ('fuel','insurance','mot','service','parking','road_tax','other')),
  note        text,
  created_at  timestamptz not null default now()
);

create table if not exists public.maintenance_reminders (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title         text not null,
  category      text default 'home',
  due_on        date,
  recurrence    text,
  last_done_on  date,
  provider      text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.subscriptions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name          text not null,
  amount        numeric(12,2) not null check (amount >= 0),
  billing_cycle text not null default 'monthly' check (billing_cycle in ('weekly','monthly','quarterly','annual')),
  next_renewal  date,
  category      text,
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.household_tasks (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title         text not null,
  due_on        date,
  recurrence    text,
  status        text not null default 'open' check (status in ('open','done')),
  is_shared     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.documents (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  module_key    text not null,
  title         text not null,
  doc_type      text,
  storage_path  text not null,
  expires_on    date,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- MODULE 6 — TRAVEL
-- ---------------------------------------------------------------------------
create table if not exists public.trips (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name          text not null,
  destination   text,
  starts_on     date,
  ends_on       date,
  budget        numeric(12,2),
  status        text not null default 'planned' check (status in ('idea','planned','booked','completed')),
  travellers    text,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.trip_items (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  trip_id       uuid not null references public.trips(id) on delete cascade,
  item_type     text not null default 'activity' check (item_type in ('flight','hotel','transport','activity','food','other')),
  title         text not null,
  starts_at     timestamptz,
  ends_at       timestamptz,
  cost          numeric(12,2),
  booking_ref   text,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.travel_wishlist (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  place         text not null,
  estimated_cost numeric(12,2),
  notes         text,
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- MODULE 7 — GOALS AND LIFE PLANNING
-- ---------------------------------------------------------------------------
create table if not exists public.goals (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title         text not null,
  category      text not null default 'personal' check (category in ('financial','health','family','career','lifestyle','education','personal')),
  description   text,
  target_value  numeric(12,2),
  current_value numeric(12,2),
  unit          text,
  start_date    date,
  deadline      date,
  status        text not null default 'active' check (status in ('active','paused','achieved','dropped')),
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.goal_milestones (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  goal_id     uuid not null references public.goals(id) on delete cascade,
  title       text not null,
  due_on      date,
  achieved_on date,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- MODULE 8 — PERSONAL AI ASSISTANT
-- ---------------------------------------------------------------------------
create table if not exists public.assistant_messages (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  role          text not null check (role in ('user','assistant','system')),
  content       text not null,
  module_scope  text,
  context_snapshot jsonb,
  created_at    timestamptz not null default now()
);

-- Every action the assistant wants to take on real records lands here FIRST
-- as 'pending' and only applies after the user confirms it. The assistant
-- never writes to a financial or family table directly.
create table if not exists public.assistant_actions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  action_type   text not null,
  module_key    text not null,
  payload       jsonb not null default '{}'::jsonb,
  summary       text not null,
  status        text not null default 'pending' check (status in ('pending','confirmed','rejected','applied','failed')),
  created_at    timestamptz not null default now(),
  decided_at    timestamptz
);

-- ---------------------------------------------------------------------------
-- is_demo on every personal table + one cleanup function
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'module_settings','daily_tasks','reminders',
    'weight_entries','food_diary_entries','saved_meals','saved_meal_items',
    'workout_plan_days','workout_sessions','exercise_performance','step_entries',
    'water_entries','sleep_entries','body_measurements','progress_photos',
    'weight_milestones','coach_messages',
    'finance_accounts','income_entries','expense_entries','bills','debts',
    'debt_payments','savings_goals','budgets','finance_scenarios',
    'family_members','family_events','family_tasks','shopping_list_items',
    'childcare_arrangements','school_records',
    'employment_records','salary_history','job_applications','interview_prep',
    'work_projects','performance_reviews','networking_contacts',
    'home_bills','vehicles','vehicle_expenses','maintenance_reminders',
    'subscriptions','household_tasks','documents',
    'trips','trip_items','travel_wishlist',
    'goals','goal_milestones','assistant_messages','assistant_actions'
  ] loop
    execute format('alter table public.%I add column if not exists is_demo boolean not null default false', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- RLS: every personal table, one policy, own rows only
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'module_settings','daily_tasks','reminders',
    'weight_entries','food_diary_entries','saved_meals','saved_meal_items',
    'workout_plan_days','workout_sessions','exercise_performance','step_entries',
    'water_entries','sleep_entries','body_measurements','progress_photos',
    'weight_milestones','coach_messages',
    'finance_accounts','income_entries','expense_entries','bills','debts',
    'debt_payments','savings_goals','budgets','finance_scenarios',
    'family_members','family_events','family_tasks','shopping_list_items',
    'childcare_arrangements','school_records',
    'employment_records','salary_history','job_applications','interview_prep',
    'work_projects','performance_reviews','networking_contacts',
    'home_bills','vehicles','vehicle_expenses','maintenance_reminders',
    'subscriptions','household_tasks','documents',
    'trips','trip_items','travel_wishlist',
    'goals','goal_milestones','assistant_messages','assistant_actions'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_own', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      t || '_own', t);
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.tg_set_updated_at()',
      t || '_updated', t);
  end loop;
end $$;

-- profiles: the row id IS the user id
alter table public.profiles enable row level security;
drop policy if exists profiles_own on public.profiles;
create policy profiles_own on public.profiles
  for all to authenticated
  using (auth.uid() = id) with check (auth.uid() = id);

drop trigger if exists profiles_updated on public.profiles;
create trigger profiles_updated before update on public.profiles
  for each row execute function public.tg_set_updated_at();

-- reference tables: readable by any signed-in user, writable by nobody
alter table public.foods enable row level security;
drop policy if exists foods_read on public.foods;
create policy foods_read on public.foods for select to authenticated using (true);

alter table public.exercises enable row level security;
drop policy if exists exercises_read on public.exercises;
create policy exercises_read on public.exercises for select to authenticated using (true);

-- ---------------------------------------------------------------------------
-- profile + default modules on signup
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  mods text[] := array['today','finance','family','fitness','career','home','travel','goals','assistant'];
  m text;
  i integer := 0;
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;

  foreach m in array mods loop
    insert into public.module_settings (user_id, module_key, enabled, position)
    values (new.id, m, true, i)
    on conflict (user_id, module_key) do nothing;
    i := i + 1;
  end loop;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- demo data removal
-- ---------------------------------------------------------------------------
create or replace function public.remove_demo_data()
returns integer language plpgsql security definer set search_path = public as $$
declare
  t text;
  total integer := 0;
  n integer;
begin
  foreach t in array array[
    'module_settings','daily_tasks','reminders',
    'weight_entries','food_diary_entries','saved_meals','saved_meal_items',
    'workout_plan_days','workout_sessions','exercise_performance','step_entries',
    'water_entries','sleep_entries','body_measurements','progress_photos',
    'weight_milestones','coach_messages',
    'finance_accounts','income_entries','expense_entries','bills','debts',
    'debt_payments','savings_goals','budgets','finance_scenarios',
    'family_members','family_events','family_tasks','shopping_list_items',
    'childcare_arrangements','school_records',
    'employment_records','salary_history','job_applications','interview_prep',
    'work_projects','performance_reviews','networking_contacts',
    'home_bills','vehicles','vehicle_expenses','maintenance_reminders',
    'subscriptions','household_tasks','documents',
    'trips','trip_items','travel_wishlist',
    'goals','goal_milestones','assistant_messages','assistant_actions'
  ] loop
    execute format('delete from public.%I where user_id = auth.uid() and is_demo', t);
    get diagnostics n = row_count;
    total := total + n;
  end loop;
  return total;
end;
$$;

-- ---------------------------------------------------------------------------
-- private storage buckets
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('progress-photos','progress-photos', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('documents','documents', false)
on conflict (id) do nothing;

drop policy if exists progress_photos_own on storage.objects;
create policy progress_photos_own on storage.objects
  for all to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists documents_own on storage.objects;
create policy documents_own on storage.objects
  for all to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------------
-- indexes that the dashboard and the reports actually use
-- ---------------------------------------------------------------------------
create index if not exists weight_entries_user_date_idx on public.weight_entries (user_id, logged_on desc);
create index if not exists food_diary_user_date_idx on public.food_diary_entries (user_id, logged_on desc);
create index if not exists step_entries_user_date_idx on public.step_entries (user_id, logged_on desc);
create index if not exists water_entries_user_date_idx on public.water_entries (user_id, logged_on desc);
create index if not exists sleep_entries_user_date_idx on public.sleep_entries (user_id, slept_on desc);
create index if not exists workout_sessions_user_date_idx on public.workout_sessions (user_id, session_date desc);
create index if not exists income_entries_user_date_idx on public.income_entries (user_id, received_on desc);
create index if not exists expense_entries_user_date_idx on public.expense_entries (user_id, spent_on desc);
create index if not exists family_events_user_start_idx on public.family_events (user_id, starts_at);
create index if not exists bills_user_due_idx on public.bills (user_id, next_due_on);
create index if not exists goals_user_status_idx on public.goals (user_id, status);
create index if not exists daily_tasks_user_date_idx on public.daily_tasks (user_id, task_date);
create index if not exists foods_name_idx on public.foods (lower(name));
