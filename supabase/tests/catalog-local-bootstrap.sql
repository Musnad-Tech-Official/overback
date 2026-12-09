-- Isolated PostgreSQL CI fixture, NOT a Supabase migration.
-- Minimal Auth contract for RLS/session tests; no real users or external services.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,is_anonymous boolean not null default false,banned_until timestamptz,phone text,phone_confirmed_at timestamptz,encrypted_password text);
create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz,created_at timestamptz,updated_at timestamptz,user_agent text);
create function auth.jwt() returns jsonb language sql stable as $fn$
 select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb
$fn$;
create function auth.uid() returns uuid language sql stable as $fn$
 select nullif(auth.jwt()->>'sub','')::uuid
$fn$;
grant usage on schema auth to anon,authenticated;
grant execute on function auth.jwt(),auth.uid() to anon,authenticated;
