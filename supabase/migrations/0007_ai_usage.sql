-- Daily call counter for the model's two endpoints.
--
-- The model costs money per call, and the owner watches that spend. An
-- in-memory counter would reset on every deploy and would not survive the
-- serverless instances Vercel spins up and down, so a cap held in memory is not
-- a cap. This table is the cap.
--
-- One row per owner per day per kind. `calls` is bumped by an upsert, so a
-- burst of concurrent requests cannot lose increments the way a read-then-write
-- would.

create table if not exists public.ai_usage (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  used_on     date not null,
  kind        text not null check (kind in ('parse', 'ask')),
  calls       integer not null default 0 check (calls >= 0),
  updated_at  timestamptz not null default now(),
  unique (user_id, used_on, kind)
);

alter table public.ai_usage enable row level security;

drop policy if exists ai_usage_own on public.ai_usage;
create policy ai_usage_own on public.ai_usage
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop trigger if exists ai_usage_updated on public.ai_usage;
create trigger ai_usage_updated before update on public.ai_usage
  for each row execute function public.tg_set_updated_at();

-- Bump the counter atomically and report whether the caller is still under the
-- cap. Doing this in one statement means two simultaneous requests cannot both
-- read "9 used" and both write "10", letting one over the limit.
create or replace function public.bump_ai_usage(p_kind text, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_used integer;
begin
  insert into public.ai_usage (user_id, used_on, kind, calls)
  values (auth.uid(), (now() at time zone 'Europe/London')::date, p_kind, 1)
  on conflict (user_id, used_on, kind)
  do update set calls = public.ai_usage.calls + 1
  returning calls into v_used;

  return v_used <= p_limit;
end;
$$;

revoke all on function public.bump_ai_usage(text, integer) from public;
grant execute on function public.bump_ai_usage(text, integer) to authenticated;
