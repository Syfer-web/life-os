-- A food note is a bigger call than a weight entry: it searches the web for
-- menu items and branded products, so it gets its own daily allowance
-- instead of competing with weight parses.
alter table public.ai_usage drop constraint if exists ai_usage_kind_check;

alter table public.ai_usage
  add constraint ai_usage_kind_check
  check (kind = any (array['parse'::text, 'ask'::text, 'search'::text, 'restore'::text, 'food'::text]));
