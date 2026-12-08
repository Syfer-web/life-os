-- Fix a trigger that made every UPDATE fail on 14 tables.
--
-- Each personal table has a BEFORE UPDATE trigger calling tg_set_updated_at(),
-- which assigns new.updated_at. Fourteen tables never had that column, so any
-- UPDATE on them raised `record "new" has no field "updated_at"`. Inserts
-- worked, which is why it went unnoticed until a restore tried to merge a row
-- that already existed.
--
-- Adding the column is the fix the trigger was written for.

alter table public.assistant_actions    add column if not exists updated_at timestamptz not null default now();
alter table public.assistant_messages   add column if not exists updated_at timestamptz not null default now();
alter table public.coach_messages       add column if not exists updated_at timestamptz not null default now();
alter table public.debt_payments        add column if not exists updated_at timestamptz not null default now();
alter table public.exercise_performance add column if not exists updated_at timestamptz not null default now();
alter table public.goal_milestones      add column if not exists updated_at timestamptz not null default now();
alter table public.performance_reviews  add column if not exists updated_at timestamptz not null default now();
alter table public.progress_photos      add column if not exists updated_at timestamptz not null default now();
alter table public.salary_history       add column if not exists updated_at timestamptz not null default now();
alter table public.saved_meal_items     add column if not exists updated_at timestamptz not null default now();
alter table public.travel_wishlist      add column if not exists updated_at timestamptz not null default now();
alter table public.vehicle_expenses     add column if not exists updated_at timestamptz not null default now();
alter table public.water_entries        add column if not exists updated_at timestamptz not null default now();
alter table public.weight_milestones    add column if not exists updated_at timestamptz not null default now();
