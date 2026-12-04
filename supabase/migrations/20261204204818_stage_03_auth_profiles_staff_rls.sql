-- Stage 03: customer profiles and staff membership access.

create table public.customer_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 100),
  created_at timestamptz not null default now()
);

-- Staff privileges never come from editable auth user_metadata.
-- One active role per staff member for the initial implementation.
create table public.staff_memberships (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in (
    'owner', 'admin', 'accountant', 'inventory', 'sales', 'support', 'content', 'courier'
  )),
  active boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.customer_profiles enable row level security;
alter table public.staff_memberships enable row level security;
revoke all on public.customer_profiles, public.staff_memberships from public, anon, authenticated;
grant select on public.customer_profiles, public.staff_memberships to authenticated;
grant insert (user_id, display_name), update (display_name) on public.customer_profiles to authenticated;

create policy customer_read_own on public.customer_profiles
  for select to authenticated using ((select auth.uid()) = user_id and coalesce((select auth.jwt()->>'is_anonymous'), 'false') = 'false');
create policy customer_insert_own on public.customer_profiles
  for insert to authenticated with check ((select auth.uid()) = user_id and coalesce((select auth.jwt()->>'is_anonymous'), 'false') = 'false');
create policy customer_update_own on public.customer_profiles
  for update to authenticated using ((select auth.uid()) = user_id and coalesce((select auth.jwt()->>'is_anonymous'), 'false') = 'false')
  with check ((select auth.uid()) = user_id and coalesce((select auth.jwt()->>'is_anonymous'), 'false') = 'false');
create policy staff_read_own on public.staff_memberships
  for select to authenticated using (active and (select auth.uid()) = user_id and coalesce((select auth.jwt()->>'is_anonymous'), 'false') = 'false');

-- No client INSERT, UPDATE, DELETE policy or grant for staff memberships.
-- No public privileged RPC or automatic owner assignment.
-- Provisioning, audit, and privileged staff management are separate work.
