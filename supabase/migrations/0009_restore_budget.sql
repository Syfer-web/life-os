-- Cap how often a backup can be restored in one day.
--
-- Restore upserts rows across every personal table, so it is the one write
-- route with no natural ceiling: a runaway loop would hammer the database
-- indefinitely. The AI routes already use public.ai_usage for exactly this,
-- so restore joins the same table rather than growing a second mechanism.
--
-- The counter is per owner per day, in the owner's own time zone, which is
-- how bump_ai_usage already works.

alter table public.ai_usage
  drop constraint ai_usage_kind_check;

alter table public.ai_usage
  add constraint ai_usage_kind_check
  check (kind = any (array['parse', 'ask', 'search', 'restore']));

-- bump_ai_usage needs no change: it takes the kind as a parameter and the
-- unique key (user_id, used_on, kind) already separates this bucket from the
-- AI ones, so a restore can never eat an ask's allowance or vice versa.
