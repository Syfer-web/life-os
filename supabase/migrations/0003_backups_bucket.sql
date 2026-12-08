-- Private bucket for automatic backups.
--
-- The scheduled job writes one JSON file per account per night using the
-- service role. There are deliberately no policies for `anon` or
-- `authenticated`: a backup contains every row a person owns, so it is never
-- readable from the browser. The owner downloads it through a signed link
-- generated on the server.

insert into storage.buckets (id, name, public)
values ('backups', 'backups', false)
on conflict (id) do nothing;
