-- The custom tab's "count" goal: each day's count is a custom_days row with
-- kind 'count' and the number in `count` (null for 'done' / 'slip' rows).
alter table public.custom_days drop constraint if exists custom_days_kind_check;
alter table public.custom_days
  add constraint custom_days_kind_check check (kind in ('done', 'slip', 'count'));
alter table public.custom_days add column if not exists count integer;
