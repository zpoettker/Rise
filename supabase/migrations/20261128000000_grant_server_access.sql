-- Rise: let the server endpoints (api/ingest.js, api/token.js) reach the
-- tables they use.
--
-- The endpoints use Supabase's secret key, which acts as the `service_role`.
-- Newer projects don't grant table access to the API roles by default (see
-- 20261125000100_grant_signed_in_access.sql), so without this the server gets
-- "permission denied". The secret key lives only in Vercel's environment.

grant usage on schema public to service_role;

-- api/token.js: count and create tokens; api/ingest.js: look a token up and
-- note when it was last used
grant select, insert, update on public.api_tokens to service_role;

-- api/ingest.js: check what's already there, then add new rows
grant select, insert, update on public.workouts, public.weights to service_role;
