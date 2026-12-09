-- Work categories: each work session can be tagged (school, coding…). The
-- category is the app's own id for it (see src/lib/categories.js); null is
-- untagged ("None"). The names and colours live in the profile's settings.
alter table public.work_sessions add column if not exists category text;
