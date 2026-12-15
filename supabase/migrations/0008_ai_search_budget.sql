-- Daily search budget, counted separately from calls.
--
-- MiniMax bills web search per search, not per call, and the model decides how
-- many to run. A cap on calls alone therefore does not bound the bill: one
-- question can run four searches, and thirty questions can run far more than
-- thirty searches. This adds a second, independent budget for searches.
--
-- A search cannot be gated before it happens, because the number a call will
-- run is only known after it returns. So this is a two-part control: read the
-- tally before the call and switch search off once the budget is spent, then
-- add what actually ran afterwards. The day's total lands at the budget plus
-- at most one call's overshoot.

alter table public.ai_usage drop constraint if exists ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check
  check (kind in ('parse', 'ask', 'search'));

-- Searches used so far today. Read before the call to decide whether the model
-- is still allowed to search.
create or replace function public.ai_searches_today()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select calls
    from public.ai_usage
    where user_id = auth.uid()
      and used_on = (now() at time zone 'Europe/London')::date
      and kind = 'search'
  ), 0);
$$;

revoke all on function public.ai_searches_today() from public;
grant execute on function public.ai_searches_today() to authenticated;

-- Add the searches a call actually ran. Unlike bump_ai_usage this never
-- refuses: the searches already happened and refusing to count them would
-- hide the spend rather than prevent it.
create or replace function public.record_ai_searches(p_count integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total integer;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;

  insert into public.ai_usage (user_id, used_on, kind, calls)
  values (auth.uid(), (now() at time zone 'Europe/London')::date, 'search',
          greatest(coalesce(p_count, 0), 0))
  on conflict (user_id, used_on, kind)
  do update set calls = public.ai_usage.calls + excluded.calls
  returning calls into v_total;

  return v_total;
end;
$$;

revoke all on function public.record_ai_searches(integer) from public;
grant execute on function public.record_ai_searches(integer) to authenticated;
