-- Household bills keep a day of the month but had no next due date, so they
-- could not be rolled forward when paid the way ordinary bills are.

alter table public.home_bills
  add column if not exists next_due_on date;
