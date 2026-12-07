-- 0002 — link a debt to the account that already represents it
--
-- Net worth used to ignore the debts table, so a loan recorded as a debt but
-- not as a liability account made net worth look better than it was. It now
-- subtracts debts, except those attached to a liability account, because that
-- account's balance already counts the same money.
--
-- Safe to run more than once.

alter table public.debts
  add column if not exists account_id uuid references public.finance_accounts(id) on delete set null;

create index if not exists debts_account_id_idx on public.debts (account_id);

comment on column public.debts.account_id is
  'Set when this debt is already represented by a liability account, so net worth does not count it twice.';
