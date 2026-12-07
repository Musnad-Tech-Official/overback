-- Request/review only. Does not erase identity or financial records.
create table overback_private.account_deletion_requests(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 state text not null default 'requested' check(state in ('requested','reviewing','cancelled')),
 requested_at timestamptz not null default now(),
 reviewed_at timestamptz,
 reviewed_by uuid,
 cancelled_at timestamptz,
 check((reviewed_at is null)=(reviewed_by is null)),
 check((state='cancelled')=(cancelled_at is not null)),
 check(state<>'reviewing' or reviewed_at is not null)
);
alter table overback_private.account_deletion_requests enable row level security;
revoke all on overback_private.account_deletion_requests from public,anon,authenticated;
create unique index account_deletion_one_open on overback_private.account_deletion_requests(user_id) where state in ('requested','reviewing');
create index account_deletion_own on overback_private.account_deletion_requests(user_id,requested_at desc,id);
create index account_deletion_queue on overback_private.account_deletion_requests(requested_at,id) where state in ('requested','reviewing');
create function overback_private.account_deletion(p_action text,p_expected_actor uuid,p_request uuid,p_page integer)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); r overback_private.account_deletion_requests%rowtype;
begin
 if actor is null or p_expected_actor is distinct from actor or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' or not exists(
  select 1 from auth.sessions s join auth.users u on u.id=s.user_id
  where s.user_id=actor and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now())
  and u.email_confirmed_at is not null and not u.is_anonymous and (u.banned_until is null or u.banned_until<=now())
 ) then raise exception 'account_deletion_access' using errcode='42501';end if;
 if p_action in ('state','request','cancel') then
  if p_action<>'state' then
   lock table public.staff_memberships in share mode;
   perform pg_advisory_xact_lock(hashtextextended('overback_account_deletion:'||actor::text,0));
  end if;
  if exists(select 1 from public.staff_memberships where user_id=actor) or exists(select 1 from overback_private.staff_applications where user_id=actor and status in ('pending','approved')) then
   return jsonb_build_object('state','staff','id',null,'requested_at',null);
  end if;
  if p_action='request' then
   if not exists(select 1 from overback_private.account_deletion_requests where user_id=actor and state in ('requested','reviewing')) and
    (select count(*) from overback_private.account_deletion_requests where user_id=actor and requested_at>now()-interval '24 hours')>=5 then
    raise exception 'account_deletion_request_limit' using errcode='22023';
   end if;
   insert into overback_private.account_deletion_requests(user_id) values(actor)
   on conflict(user_id) where state in ('requested','reviewing') do nothing;
  elsif p_action='cancel' then
   if p_request is null then raise exception 'invalid_request' using errcode='22023';end if;
   update overback_private.account_deletion_requests set state='cancelled',cancelled_at=now()
    where id=p_request and user_id=actor and state in ('requested','reviewing');
   if not found and not exists(select 1 from overback_private.account_deletion_requests where id=p_request and user_id=actor and state='cancelled') then
    raise exception 'request_not_available' using errcode='22023';
   end if;
  end if;
  select * into r from overback_private.account_deletion_requests where user_id=actor order by (state in ('requested','reviewing')) desc,requested_at desc,id desc limit 1;
  return jsonb_build_object('state',coalesce(r.state,'none'),'id',r.id,'requested_at',r.requested_at);
 end if;
 perform 1 from public.staff_memberships where user_id=actor and active and role='owner' for share;
 if not found then raise exception 'account_deletion_access' using errcode='42501';end if;
 if p_action='list' then
  if p_page is null or p_page not between 0 and 1000 then raise exception 'invalid_page' using errcode='22023';end if;
  return coalesce((select jsonb_agg(to_jsonb(q) order by q.requested_at,q.id) from (
   select d.id,d.user_id,d.state,d.requested_at,u.email,
    exists(select 1 from public.customer_orders o where o.customer_id=d.user_id) as has_orders,
    exists(select 1 from overback_private.checkout_holds h where h.user_id=d.user_id) as has_holds,
    (exists(select 1 from public.staff_memberships m where m.user_id=d.user_id) or exists(select 1 from overback_private.staff_applications a where a.user_id=d.user_id and a.status in ('pending','approved'))) as staff_account
   from overback_private.account_deletion_requests d join auth.users u on u.id=d.user_id
   where d.state in ('requested','reviewing') order by d.requested_at,d.id limit 21 offset p_page*20
  )q),'[]'::jsonb);
 end if;
 if p_action is distinct from 'review' or p_request is null then raise exception 'invalid_action' using errcode='22023';end if;
 select * into r from overback_private.account_deletion_requests where id=p_request for update;
 if not found or r.state='cancelled' then raise exception 'request_not_available' using errcode='22023';end if;
 if r.state='requested' then update overback_private.account_deletion_requests set state='reviewing',reviewed_at=now(),reviewed_by=actor where id=r.id;end if;
 return jsonb_build_object('state','reviewing');
end $fn$;
revoke all on function overback_private.account_deletion(text,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function overback_private.account_deletion(text,uuid,uuid,integer) to authenticated;
create function public.overback_account_deletion(p_action text,p_expected_actor uuid,p_request uuid default null,p_page integer default 0)
returns jsonb language sql security invoker set search_path='' as $fn$ select overback_private.account_deletion(p_action,p_expected_actor,p_request,p_page) $fn$;
revoke all on function public.overback_account_deletion(text,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.overback_account_deletion(text,uuid,uuid,integer) to authenticated;
