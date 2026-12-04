-- Applied migration RLS assertions. Disposable local DB only; fixtures rolled back.
-- The hosted prelaunch test used the same assertions in a guarded subtransaction.
begin;
insert into auth.users (id, email, aud, role)
values
 ('c0000000-0000-4000-8000-000000000001', 'stage03-a@example.invalid', 'authenticated', 'authenticated'),
 ('c0000000-0000-4000-8000-000000000002', 'stage03-b@example.invalid', 'authenticated', 'authenticated'),
 ('c0000000-0000-4000-8000-000000000003', 'stage03-c@example.invalid', 'authenticated', 'authenticated');
insert into public.customer_profiles (user_id,display_name) values
 ('c0000000-0000-4000-8000-000000000001','Test A'),
 ('c0000000-0000-4000-8000-000000000002','Test B');
insert into public.staff_memberships (user_id,role,active) values
 ('c0000000-0000-4000-8000-000000000002','courier',true);
set local role anon;
do $$
begin
  begin
    perform * from public.customer_profiles;
    raise exception 'anon unexpectedly read profiles';
  exception when insufficient_privilege then null;
  end;
  begin
    perform * from public.staff_memberships;
    raise exception 'anon unexpectedly read staff memberships';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','c0000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"c0000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
do $$
declare n integer;
begin
  select count(*) into n from public.customer_profiles;
  if n <> 1 then raise exception 'profile isolation failed'; end if;
  update public.customer_profiles set display_name = 'Updated A'
    where user_id = 'c0000000-0000-4000-8000-000000000001';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'own update failed'; end if;
  update public.customer_profiles set display_name = 'Forbidden'
    where user_id = 'c0000000-0000-4000-8000-000000000002';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'cross-user update allowed'; end if;
  select count(*) into n from public.staff_memberships;
  if n <> 0 then raise exception 'customer can read another staff role'; end if;
  begin
    insert into public.staff_memberships (user_id,role,active)
      values ('c0000000-0000-4000-8000-000000000001','owner',true);
    raise exception 'customer escalated role';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.staff_memberships set active = true;
    raise exception 'client can update staff roles';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.customer_profiles (user_id,display_name) values ('c0000000-0000-4000-8000-000000000003','Forbidden');
    raise exception 'cross-user insert allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.customer_profiles set user_id='c0000000-0000-4000-8000-000000000003';
    raise exception 'client can modify owner id';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.customer_profiles;
    raise exception 'client can delete profiles';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','c0000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"c0000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$
declare n integer;
begin
  select count(*) into n from public.staff_memberships where role='courier' and active;
  if n <> 1 then raise exception 'staff cannot read own active membership'; end if;
  begin
    update public.staff_memberships set role='owner';
    raise exception 'staff can escalate role';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
update public.staff_memberships set active=false where user_id='c0000000-0000-4000-8000-000000000002';
set local role authenticated;
do $$ begin if (select count(*) from public.staff_memberships) <> 0 then raise exception 'inactive staff visible'; end if; end $$;
reset role;
update public.staff_memberships set active=true where user_id='c0000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"c0000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":true}',true);
do $$ begin if (select count(*) from public.customer_profiles) <> 0 or (select count(*) from public.staff_memberships) <> 0 then raise exception 'anonymous session gained access'; end if; end $$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','c0000000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"sub":"c0000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$
begin
  insert into public.customer_profiles(user_id,display_name) values ('c0000000-0000-4000-8000-000000000003','Test C');
  if (select count(*) from public.customer_profiles) <> 1 then raise exception 'own profile insert failed'; end if;
end $$;
reset role;
rollback;
