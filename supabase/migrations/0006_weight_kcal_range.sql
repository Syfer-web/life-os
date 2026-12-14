-- Daily calorie range on the weight entry.
--
-- Calories previously existed only per food item (food_diary_entries.kcal), so a
-- daily total that was never a food log - an estimate, a range, a day the log
-- was incomplete - had nowhere to live except weight_entries.note. That made it
-- unchartable text.
--
-- kcal_min / kcal_max hold an estimated RANGE. Both are nullable: a day with no
-- usable figure leaves them NULL and keeps the reason in note. A range is always
-- stored as a pair, so a lone figure goes in both.

alter table public.weight_entries
  add column if not exists kcal_min integer,
  add column if not exists kcal_max integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'weight_entries_kcal_range_check'
  ) then
    alter table public.weight_entries
      add constraint weight_entries_kcal_range_check
      check (
        (kcal_min is null and kcal_max is null)
        or (kcal_min is not null and kcal_max is not null
            and kcal_min >= 0 and kcal_max >= kcal_min and kcal_max <= 20000)
      );
  end if;
end $$;

-- Backfill the eight December 2026 rows whose calories were stored as note text.
-- Only the range moves into the columns; the qualifier stays in note.
update public.weight_entries set kcal_min = 1610, kcal_max = 1905, note = null
  where user_id = 'd7380bb0-a01b-4b03-bc32-7fef5f08a352' and logged_on = '2026-12-08'
    and kcal_min is null;
update public.weight_entries set kcal_min = 1830, kcal_max = 2130, note = null
  where user_id = 'd7380bb0-a01b-4b03-bc32-7fef5f08a352' and logged_on = '2026-12-09'
    and kcal_min is null;
update public.weight_entries set kcal_min = 1530, kcal_max = 1840, note = '*'
  where user_id = 'd7380bb0-a01b-4b03-bc32-7fef5f08a352' and logged_on = '2026-12-13'
    and kcal_min is null;
update public.weight_entries set kcal_min = 1774, kcal_max = 2269, note = null
  where user_id = 'd7380bb0-a01b-4b03-bc32-7fef5f08a352' and logged_on = '2026-12-14'
    and kcal_min is null;

-- The four days with no usable figure keep their reason and stay NULL.
update public.weight_entries set note = 'Morning weigh-in · Calories not reliably calculated'
  where user_id = 'd7380bb0-a01b-4b03-bc32-7fef5f08a352' and logged_on = '2026-12-07'
    and kcal_min is null;
update public.weight_entries set note = 'Food log incomplete'
  where user_id = 'd7380bb0-a01b-4b03-bc32-7fef5f08a352'
    and logged_on in ('2026-12-10', '2026-12-11') and kcal_min is null;
update public.weight_entries set note = 'Morning weigh-in · Partial log only'
  where user_id = 'd7380bb0-a01b-4b03-bc32-7fef5f08a352' and logged_on = '2026-12-12'
    and kcal_min is null;
