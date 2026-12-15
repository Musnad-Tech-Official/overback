-- Owner-only staff administration. Privileged implementation stays in a non-exposed schema.
create schema overback_private;
revoke all on schema overback_private from public, anon, authenticated;
grant usage on schema overback_private to authenticated;
create table overback_private.staff_audit (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  target_id uuid not null,
  previous_role text,
  previous_active boolean,
  new_role text not null,
  new_active boolean not null,
  created_at timestamptz not null default now()
);
alter table overback_private.staff_audit enable row level security;
revoke all on overback_private.staff_audit from public, anon, authenticated;
revoke all on sequence overback_private.staff_audit_id_seq from public, anon, authenticated;
create function overback_private.manage_staff(p_action text, p_email text, p_role text, p_active boolean)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
  actor uuid := auth.uid();
  target uuid;
  old_role text;
  old_active boolean;
  target_ok boolean;
begin
  if actor is null or coalesce(auth.jwt()->>'is_anonymous','false') <> 'false'
    or not exists (
      select 1 from auth.sessions s join auth.users u on u.id=s.user_id
      where s.user_id=actor and s.id::text=auth.jwt()->>'session_id'
        and (s.not_after is null or s.not_after>now())
        and u.email_confirmed_at is not null and not u.is_anonymous
        and (u.banned_until is null or u.banned_until<=now())
    ) then raise exception 'staff_access_denied' using errcode='42501'; end if;
  if p_action = 'set' then
    lock table public.staff_memberships in share row exclusive mode;
  end if;
  perform 1 from public.staff_memberships where user_id=actor and role='owner' and active for share;
  if not found then raise exception 'staff_access_denied' using errcode='42501'; end if;
  if p_action = 'list' then
    return jsonb_build_object(
      'members',coalesce((select jsonb_agg(to_jsonb(m)) from (
        select s.user_id,s.role,s.active,u.email,s.created_at
        from public.staff_memberships s join auth.users u on u.id=s.user_id
        order by s.created_at,s.user_id limit 500
      ) m),'[]'::jsonb),
      'audit',coalesce((select jsonb_agg(to_jsonb(a)) from (
        select id::text,actor_id,target_id,previous_role,previous_active,new_role,new_active,created_at
        from overback_private.staff_audit order by id desc limit 50
      ) a),'[]'::jsonb));
  end if;
  if p_action is distinct from 'set' or p_email is null or char_length(btrim(p_email)) not between 3 and 254
    or p_role is null or p_role not in ('admin','accountant','inventory','sales','support','content','courier')
    or p_active is null then raise exception 'invalid_staff_input' using errcode='22023'; end if;
  begin
    select u.id,(u.email_confirmed_at is not null and not u.is_anonymous
       and (u.banned_until is null or u.banned_until<=now()))
      into strict target,target_ok from auth.users u where lower(u.email)=lower(btrim(p_email)) for share;
  exception when no_data_found or too_many_rows then
    raise exception 'staff_target_unavailable' using errcode='22023';
  end;
  if target=actor then raise exception 'owner_change_forbidden' using errcode='42501'; end if;
  select role,active into old_role,old_active from public.staff_memberships where user_id=target for update;
  if old_role='owner' then raise exception 'owner_change_forbidden' using errcode='42501'; end if;
  if p_active and target_ok is distinct from true then raise exception 'staff_target_unavailable' using errcode='22023'; end if;
  if old_role is null and not p_active then raise exception 'staff_target_unavailable' using errcode='22023'; end if;
  if old_role is not distinct from p_role and old_active is not distinct from p_active then
    return jsonb_build_object('changed',false);
  end if;
  insert into public.staff_memberships(user_id,role,active) values(target,p_role,p_active)
    on conflict(user_id) do update set role=excluded.role,active=excluded.active;
  insert into overback_private.staff_audit(actor_id,target_id,previous_role,previous_active,new_role,new_active)
    values(actor,target,old_role,old_active,p_role,p_active);
  return jsonb_build_object('changed',true);
end;
$fn$;
revoke all on function overback_private.manage_staff(text,text,text,boolean) from public,anon,authenticated;
grant execute on function overback_private.manage_staff(text,text,text,boolean) to authenticated;
create function public.overback_staff_manage(p_action text,p_email text default null,p_role text default null,p_active boolean default null)
returns jsonb language sql security invoker set search_path = '' as $fn$
  select overback_private.manage_staff(p_action,p_email,p_role,p_active);
$fn$;
revoke all on function public.overback_staff_manage(text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.overback_staff_manage(text,text,text,boolean) to authenticated;
