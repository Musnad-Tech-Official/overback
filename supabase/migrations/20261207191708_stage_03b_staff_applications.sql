-- Candidate: private employee applications; no role granted by signup or submit.
create table overback_private.staff_applications(
 user_id uuid primary key references auth.users(id) on delete cascade,
 full_name text not null check(char_length(btrim(full_name)) between 2 and 100),
 phone text not null check(phone ~ '^\+?[0-9]{7,15}$'),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 created_at timestamptz not null default now(),
 decided_at timestamptz,
 decided_by uuid,
 decision_note text check(char_length(decision_note)<=500),
 check((status='pending' and decided_at is null and decided_by is null) or (status<>'pending' and decided_at is not null and decided_by is not null))
);
alter table overback_private.staff_applications enable row level security;
revoke all on overback_private.staff_applications from public,anon,authenticated;
create index staff_applications_queue_idx on overback_private.staff_applications(status,created_at,user_id);

create function overback_private.staff_application(p_action text,p_name text,p_phone text,p_target uuid,p_role text,p_note text,p_page integer)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); app overback_private.staff_applications%rowtype; member public.staff_memberships%rowtype; target_email text; state text;
begin
 if actor is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' or not exists(
 select 1 from auth.sessions s join auth.users u on u.id=s.user_id
 where s.user_id=actor and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now()) and u.email_confirmed_at is not null and u.email is not null and not u.is_anonymous and (u.banned_until is null or u.banned_until<=now())
 ) then raise exception 'staff_application_access' using errcode='42501';end if;
 if p_action in ('state','submit') then
  if p_action='submit' then lock table public.staff_memberships in share row exclusive mode;end if;
  select * into member from public.staff_memberships where user_id=actor;
  if member.user_id is not null then return jsonb_build_object('state',case when member.active then 'active' else 'disabled' end);end if;
  if p_action='submit' then
   if p_name is null or char_length(btrim(p_name)) not between 2 and 100 or p_phone is null or p_phone !~ '^\+?[0-9]{7,15}$' then raise exception 'invalid_staff_application' using errcode='22023';end if;
   insert into overback_private.staff_applications(user_id,full_name,phone) values(actor,btrim(p_name),p_phone) on conflict(user_id) do nothing;
  end if;
  select * into app from overback_private.staff_applications where user_id=actor;
  return jsonb_build_object('state',coalesce(app.status,'none'));
 end if;
 if p_action in ('approve','reject') then lock table public.staff_memberships in share row exclusive mode;end if;
 perform 1 from public.staff_memberships where user_id=actor and role='owner' and active for share;
 if not found then raise exception 'staff_application_access' using errcode='42501';end if;
 if p_action='list' then
  if p_page is null or p_page not between 0 and 1000 then raise exception 'invalid_staff_application_page' using errcode='22023';end if;
  return coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at,q.user_id) from (
   select a.user_id,a.full_name,a.phone,u.email,a.created_at,a.status
   from overback_private.staff_applications a join auth.users u on u.id=a.user_id
   where a.status='pending' and not exists(select 1 from public.staff_memberships s where s.user_id=a.user_id)
   order by a.created_at,a.user_id limit 21 offset p_page*20
  )q),'[]'::jsonb);
 end if;
 if p_action is null or p_action not in ('approve','reject') or p_target is null or p_target=actor or p_note is null or char_length(btrim(p_note)) not between 3 and 500 then raise exception 'invalid_staff_application_decision' using errcode='22023';end if;
 select * into app from overback_private.staff_applications where user_id=p_target for update;
 if not found or app.status<>'pending' or exists(select 1 from public.staff_memberships where user_id=p_target) then raise exception 'staff_application_not_pending' using errcode='22023';end if;
 if p_action='approve' then
  if p_role is null or p_role not in ('admin','accountant','inventory','sales','support','content','courier') then raise exception 'invalid_staff_role' using errcode='22023';end if;
  select email into target_email from auth.users where id=p_target and email_confirmed_at is not null and not is_anonymous and (banned_until is null or banned_until<=now()) for share;
  if target_email is null then raise exception 'staff_target_unavailable' using errcode='22023';end if;
  perform overback_private.manage_staff('set',target_email,p_role,true);
  if not exists(select 1 from public.staff_memberships where user_id=p_target and role=p_role and active) then raise exception 'staff_target_mismatch' using errcode='22023';end if;
 end if;
 state:=case when p_action='approve' then 'approved' else 'rejected' end;
 update overback_private.staff_applications set status=state,decided_at=now(),decided_by=actor,decision_note=btrim(p_note) where user_id=p_target;
 return jsonb_build_object('state',state);
end $fn$;
revoke all on function overback_private.staff_application(text,text,text,uuid,text,text,integer) from public,anon,authenticated;
grant execute on function overback_private.staff_application(text,text,text,uuid,text,text,integer) to authenticated;
create function public.overback_staff_application(p_action text,p_name text default null,p_phone text default null,p_target uuid default null,p_role text default null,p_note text default null,p_page integer default 0)
returns jsonb language sql security invoker set search_path='' as $fn$ select overback_private.staff_application(p_action,p_name,p_phone,p_target,p_role,p_note,p_page) $fn$;
revoke all on function public.overback_staff_application(text,text,text,uuid,text,text,integer) from public,anon,authenticated;
grant execute on function public.overback_staff_application(text,text,text,uuid,text,text,integer) to authenticated;
