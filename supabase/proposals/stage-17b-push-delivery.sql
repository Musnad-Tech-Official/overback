-- Native push candidate. Apply after customer-payment-notifications.sql. Poll durable events; do not add external requests to commerce transactions.
-- Every registration is tied to a verified, still-live Auth session. Tokens are private.
create table overback_private.push_devices(
 id uuid primary key default gen_random_uuid(),
 customer_id uuid not null references auth.users(id) on delete cascade,
 session_id uuid not null,
 token text not null unique check(token ~ '^(ExpoPushToken|ExponentPushToken)\[[A-Za-z0-9_-]{8,200}\]$'),
 platform text not null check(platform in ('android','ios')),
 registered_at timestamptz not null default clock_timestamp(),
 refreshed_at timestamptz not null default clock_timestamp()
);
alter table overback_private.push_devices enable row level security;
revoke all on overback_private.push_devices from public,anon,authenticated;
create index push_devices_customer_idx on overback_private.push_devices(customer_id);
create table overback_private.push_deliveries(
 id uuid primary key default gen_random_uuid(),
 device_id uuid not null references overback_private.push_devices(id) on delete cascade,
 event_key text not null check(event_key ~ '^(order:[0-9]{1,19}|support:[0-9a-f-]{36}|payment:[0-9]{1,19})),
 event_at timestamptz not null,
 state text not null default 'pending' check(state in ('pending','sending','ticket','checking','delivered','failed','uncertain')),
 lease uuid,lease_until timestamptz,
 receipt_id uuid, next_at timestamptz not null default clock_timestamp(),
 attempts integer not null default 0 check(attempts between 0 and 6),
 unique(device_id,event_key)
);
alter table overback_private.push_deliveries enable row level security;
revoke all on overback_private.push_deliveries from public,anon,authenticated;
create index push_delivery_queue_idx on overback_private.push_deliveries(state,next_at);
create function overback_private.push_device_live(p_device uuid)
returns boolean language sql stable security invoker set search_path='' as $fn$
 select exists(select 1 from overback_private.push_devices d join auth.sessions s on s.id=d.session_id and s.user_id=d.customer_id join auth.users u on u.id=d.customer_id
 where d.id=p_device and d.refreshed_at>statement_timestamp()-interval '7 days' and (u.email_confirmed_at is not null or (u.phone_confirmed_at is not null and nullif(u.phone,'') is not null)) and not u.is_anonymous
 and (u.banned_until is null or u.banned_until<=statement_timestamp()) and (s.not_after is null or s.not_after>statement_timestamp()))
$fn$;
revoke all on function overback_private.push_device_live(uuid) from public,anon,authenticated;
create function overback_private.register_push_device(p_user uuid,p_token text,p_platform text)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare d overback_private.push_devices%rowtype;sid uuid;out_id uuid;
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'push_access_denied' using errcode='42501';end if;
 if p_token is null or p_token !~ '^(ExpoPushToken|ExponentPushToken)\[[A-Za-z0-9_-]{8,200}\]$' or p_platform is null or p_platform not in ('android','ios') then raise exception 'invalid_push_device' using errcode='22023';end if;
 sid:=(auth.jwt()->>'session_id')::uuid;
 perform pg_advisory_xact_lock(hashtextextended(p_token,171700));
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,171701));
 select * into d from overback_private.push_devices where token=p_token for update;
 if found then
  if d.customer_id=p_user and d.session_id=sid then
   update overback_private.push_devices set refreshed_at=clock_timestamp() where id=d.id;
   return d.id;
  end if;
  if d.customer_id<>p_user and overback_private.push_device_live(d.id) then raise exception 'push_device_already_bound' using errcode='42501';end if;
  delete from overback_private.push_devices where id=d.id;
 end if;
 delete from overback_private.push_devices where customer_id=p_user and not overback_private.push_device_live(id);
 if (select count(*) from overback_private.push_devices where customer_id=p_user)>=5 then raise exception 'push_device_limit' using errcode='22023';end if;
 insert into overback_private.push_devices(customer_id,session_id,token,platform) values(p_user,sid,p_token,p_platform) returning id into out_id;
 return out_id;
end $fn$;
create function overback_private.unregister_push_device(p_user uuid,p_device uuid)
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'push_access_denied' using errcode='42501';end if;
 delete from overback_private.push_devices where id=p_device and customer_id=p_user and session_id::text=auth.jwt()->>'session_id';
 return true;
end $fn$;
create function public.overback_register_push_device(p_user uuid,p_token text,p_platform text) returns uuid language sql volatile security invoker set search_path='' as $fn$ select overback_private.register_push_device(p_user,p_token,p_platform) $fn$;
create function public.overback_unregister_push_device(p_user uuid,p_device uuid) returns boolean language sql volatile security invoker set search_path='' as $fn$ select overback_private.unregister_push_device(p_user,p_device) $fn$;
revoke all on function overback_private.register_push_device(uuid,text,text),overback_private.unregister_push_device(uuid,uuid),public.overback_register_push_device(uuid,text,text),public.overback_unregister_push_device(uuid,uuid) from public,anon,authenticated;
grant execute on function overback_private.register_push_device(uuid,text,text),overback_private.unregister_push_device(uuid,uuid),public.overback_register_push_device(uuid,text,text),public.overback_unregister_push_device(uuid,uuid) to authenticated;

-- Worker functions have service-role-only execution and no customer input token projection.
create function overback_private.claim_push_batch(p_limit integer)
returns jsonb language plpgsql volatile security definer set search_path='' as $fn$
declare result jsonb;
begin
 if p_limit is null or p_limit not between 1 and 100 then raise exception 'invalid_push_batch' using errcode='22023';end if;
 -- A lost send response is uncertain, not retried blindly. Receipt lookups are safe to retry.
 update overback_private.push_deliveries set state='uncertain',lease=null,lease_until=null where state='sending' and lease_until<=clock_timestamp();
 update overback_private.push_deliveries set state=case when attempts>=6 then 'uncertain' else 'ticket' end,lease=null,lease_until=null where state='checking' and lease_until<=clock_timestamp();
 delete from overback_private.push_devices d where not overback_private.push_device_live(d.id);
 delete from overback_private.push_deliveries where event_at<clock_timestamp()-interval '7 days';
 insert into overback_private.push_deliveries(device_id,event_key,event_at)
 select d.id,e.event_key,e.event_at from overback_private.push_devices d cross join lateral (
  select 'order:'||o.id::text event_key,o.created_at event_at from overback_private.order_events o join public.customer_orders c on c.id=o.order_id where c.customer_id=d.customer_id and o.created_at>=greatest(d.registered_at,statement_timestamp()-interval '24 hours')
  union all
  select 'support:'||m.id::text,m.created_at from overback_private.support_messages m join overback_private.support_tickets t on t.id=m.ticket_id where t.customer_id=d.customer_id and m.sender='staff' and m.created_at>=greatest(d.registered_at,statement_timestamp()-interval '24 hours')
  union all
  select 'payment:'||p.id::text,p.created_at from overback_private.payment_notification_events p join public.customer_orders o on o.id=p.order_id where o.customer_id=d.customer_id and p.created_at>=greatest(d.registered_at,statement_timestamp()-interval '24 hours')
 ) e
 where not exists(select 1 from overback_private.customer_notification_reads r where r.customer_id=d.customer_id and r.event_key=e.event_key)
 on conflict(device_id,event_key) do nothing;
 update overback_private.push_deliveries j set state='failed' from overback_private.push_devices d
 where j.device_id=d.id and j.state='pending' and (j.event_at<statement_timestamp()-interval '24 hours' or exists(select 1 from overback_private.customer_notification_reads r where r.customer_id=d.customer_id and r.event_key=j.event_key));
 with candidates as (select j.id,j.state from overback_private.push_deliveries j where j.state in ('pending','ticket') and j.next_at<=statement_timestamp() and j.attempts<6 and overback_private.push_device_live(j.device_id) order by j.next_at,j.id limit p_limit for update skip locked),
 claimed as (update overback_private.push_deliveries j set state=case when c.state='pending' then 'sending' else 'checking' end,lease=gen_random_uuid(),lease_until=clock_timestamp()+interval '2 minutes',attempts=j.attempts+1 from candidates c where j.id=c.id returning j.*)
 select coalesce(jsonb_agg(jsonb_build_object('id',j.id,'lease',j.lease,'mode',case when j.state='sending' then 'send' else 'receipt' end,'token',case when j.state='sending' then d.token else null end,'receipt_id',j.receipt_id)),'[]'::jsonb) into result from claimed j join overback_private.push_devices d on d.id=j.device_id;
 return result;
end $fn$;
create function overback_private.finish_push_attempt(p_id uuid,p_lease uuid,p_outcome text,p_receipt uuid)
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
declare j overback_private.push_deliveries%rowtype;
begin
 select * into j from overback_private.push_deliveries where id=p_id and lease=p_lease and lease_until>clock_timestamp() for update;
 if not found then return false;end if;
 if p_outcome='unregistered' and j.state in ('sending','checking') then delete from overback_private.push_devices where id=j.device_id;return true;end if;
 if j.state='sending' then
  if p_outcome='ticket' and p_receipt is not null then
   update overback_private.push_deliveries set state='ticket',receipt_id=p_receipt,next_at=clock_timestamp()+interval '15 minutes',lease=null,lease_until=null where id=j.id;
   return true;
  elsif p_outcome in ('failed','uncertain') and p_receipt is null then
   update overback_private.push_deliveries set state=p_outcome,lease=null,lease_until=null where id=j.id;return true;
  end if;
 elsif j.state='checking' and p_receipt is null then
  if p_outcome in ('delivered','failed','uncertain') then update overback_private.push_deliveries set state=p_outcome,lease=null,lease_until=null where id=j.id;return true;
  elsif p_outcome='retry' then update overback_private.push_deliveries set state=case when attempts>=6 then 'uncertain' else 'ticket' end,next_at=clock_timestamp()+interval '15 minutes',lease=null,lease_until=null where id=j.id;return true;
  end if;
 end if;
 raise exception 'invalid_push_result' using errcode='22023';
end $fn$;
create function public.overback_claim_push_batch(p_limit integer) returns jsonb language sql volatile security invoker set search_path='' as $fn$ select overback_private.claim_push_batch(p_limit) $fn$;
create function public.overback_finish_push_attempt(p_id uuid,p_lease uuid,p_outcome text,p_receipt uuid) returns boolean language sql volatile security invoker set search_path='' as $fn$ select overback_private.finish_push_attempt(p_id,p_lease,p_outcome,p_receipt) $fn$;
revoke all on function overback_private.claim_push_batch(integer),overback_private.finish_push_attempt(uuid,uuid,text,uuid),public.overback_claim_push_batch(integer),public.overback_finish_push_attempt(uuid,uuid,text,uuid) from public,anon,authenticated;
grant usage on schema overback_private to service_role;
grant execute on function overback_private.claim_push_batch(integer),overback_private.finish_push_attempt(uuid,uuid,text,uuid),public.overback_claim_push_batch(integer),public.overback_finish_push_attempt(uuid,uuid,text,uuid) to service_role;
),
 event_at timestamptz not null,
 state text not null default 'pending' check(state in ('pending','sending','ticket','checking','delivered','failed','uncertain')),
 lease uuid,lease_until timestamptz,
 receipt_id uuid, next_at timestamptz not null default clock_timestamp(),
 attempts integer not null default 0 check(attempts between 0 and 6),
 unique(device_id,event_key)
);
alter table overback_private.push_deliveries enable row level security;
revoke all on overback_private.push_deliveries from public,anon,authenticated;
create index push_delivery_queue_idx on overback_private.push_deliveries(state,next_at);
create function overback_private.push_device_live(p_device uuid)
returns boolean language sql stable security invoker set search_path='' as $fn$
 select exists(select 1 from overback_private.push_devices d join auth.sessions s on s.id=d.session_id and s.user_id=d.customer_id join auth.users u on u.id=d.customer_id
 where d.id=p_device and d.refreshed_at>statement_timestamp()-interval '7 days' and u.email_confirmed_at is not null and not u.is_anonymous
 and (u.banned_until is null or u.banned_until<=statement_timestamp()) and (s.not_after is null or s.not_after>statement_timestamp()))
$fn$;
revoke all on function overback_private.push_device_live(uuid) from public,anon,authenticated;
create function overback_private.register_push_device(p_user uuid,p_token text,p_platform text)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare d overback_private.push_devices%rowtype;sid uuid;out_id uuid;
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'push_access_denied' using errcode='42501';end if;
 if p_token is null or p_token !~ '^(ExpoPushToken|ExponentPushToken)\[[A-Za-z0-9_-]{8,200}\]$' or p_platform is null or p_platform not in ('android','ios') then raise exception 'invalid_push_device' using errcode='22023';end if;
 sid:=(auth.jwt()->>'session_id')::uuid;
 perform pg_advisory_xact_lock(hashtextextended(p_token,171700));
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,171701));
 select * into d from overback_private.push_devices where token=p_token for update;
 if found then
  if d.customer_id=p_user and d.session_id=sid then
   update overback_private.push_devices set refreshed_at=clock_timestamp() where id=d.id;
   return d.id;
  end if;
  if d.customer_id<>p_user and overback_private.push_device_live(d.id) then raise exception 'push_device_already_bound' using errcode='42501';end if;
  delete from overback_private.push_devices where id=d.id;
 end if;
 delete from overback_private.push_devices where customer_id=p_user and not overback_private.push_device_live(id);
 if (select count(*) from overback_private.push_devices where customer_id=p_user)>=5 then raise exception 'push_device_limit' using errcode='22023';end if;
 insert into overback_private.push_devices(customer_id,session_id,token,platform) values(p_user,sid,p_token,p_platform) returning id into out_id;
 return out_id;
end $fn$;
create function overback_private.unregister_push_device(p_user uuid,p_device uuid)
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'push_access_denied' using errcode='42501';end if;
 delete from overback_private.push_devices where id=p_device and customer_id=p_user and session_id::text=auth.jwt()->>'session_id';
 return true;
end $fn$;
create function public.overback_register_push_device(p_user uuid,p_token text,p_platform text) returns uuid language sql volatile security invoker set search_path='' as $fn$ select overback_private.register_push_device(p_user,p_token,p_platform) $fn$;
create function public.overback_unregister_push_device(p_user uuid,p_device uuid) returns boolean language sql volatile security invoker set search_path='' as $fn$ select overback_private.unregister_push_device(p_user,p_device) $fn$;
revoke all on function overback_private.register_push_device(uuid,text,text),overback_private.unregister_push_device(uuid,uuid),public.overback_register_push_device(uuid,text,text),public.overback_unregister_push_device(uuid,uuid) from public,anon,authenticated;
grant execute on function overback_private.register_push_device(uuid,text,text),overback_private.unregister_push_device(uuid,uuid),public.overback_register_push_device(uuid,text,text),public.overback_unregister_push_device(uuid,uuid) to authenticated;

-- Worker functions have service-role-only execution and no customer input token projection.
create function overback_private.claim_push_batch(p_limit integer)
returns jsonb language plpgsql volatile security definer set search_path='' as $fn$
declare result jsonb;
begin
 if p_limit is null or p_limit not between 1 and 100 then raise exception 'invalid_push_batch' using errcode='22023';end if;
 -- A lost send response is uncertain, not retried blindly. Receipt lookups are safe to retry.
 update overback_private.push_deliveries set state='uncertain',lease=null,lease_until=null where state='sending' and lease_until<=clock_timestamp();
 update overback_private.push_deliveries set state=case when attempts>=6 then 'uncertain' else 'ticket' end,lease=null,lease_until=null where state='checking' and lease_until<=clock_timestamp();
 delete from overback_private.push_devices d where not overback_private.push_device_live(d.id);
 delete from overback_private.push_deliveries where event_at<clock_timestamp()-interval '7 days';
 insert into overback_private.push_deliveries(device_id,event_key,event_at)
 select d.id,e.event_key,e.event_at from overback_private.push_devices d cross join lateral (
  select 'order:'||o.id::text event_key,o.created_at event_at from overback_private.order_events o join public.customer_orders c on c.id=o.order_id where c.customer_id=d.customer_id and o.created_at>=greatest(d.registered_at,statement_timestamp()-interval '24 hours')
  union all
  select 'support:'||m.id::text,m.created_at from overback_private.support_messages m join overback_private.support_tickets t on t.id=m.ticket_id where t.customer_id=d.customer_id and m.sender='staff' and m.created_at>=greatest(d.registered_at,statement_timestamp()-interval '24 hours')
 ) e
 where not exists(select 1 from overback_private.customer_notification_reads r where r.customer_id=d.customer_id and r.event_key=e.event_key)
 on conflict(device_id,event_key) do nothing;
 update overback_private.push_deliveries j set state='failed' from overback_private.push_devices d
 where j.device_id=d.id and j.state='pending' and (j.event_at<statement_timestamp()-interval '24 hours' or exists(select 1 from overback_private.customer_notification_reads r where r.customer_id=d.customer_id and r.event_key=j.event_key));
 with candidates as (select j.id,j.state from overback_private.push_deliveries j where j.state in ('pending','ticket') and j.next_at<=statement_timestamp() and j.attempts<6 and overback_private.push_device_live(j.device_id) order by j.next_at,j.id limit p_limit for update skip locked),
 claimed as (update overback_private.push_deliveries j set state=case when c.state='pending' then 'sending' else 'checking' end,lease=gen_random_uuid(),lease_until=clock_timestamp()+interval '2 minutes',attempts=j.attempts+1 from candidates c where j.id=c.id returning j.*)
 select coalesce(jsonb_agg(jsonb_build_object('id',j.id,'lease',j.lease,'mode',case when j.state='sending' then 'send' else 'receipt' end,'token',case when j.state='sending' then d.token else null end,'receipt_id',j.receipt_id)),'[]'::jsonb) into result from claimed j join overback_private.push_devices d on d.id=j.device_id;
 return result;
end $fn$;
create function overback_private.finish_push_attempt(p_id uuid,p_lease uuid,p_outcome text,p_receipt uuid)
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
declare j overback_private.push_deliveries%rowtype;
begin
 select * into j from overback_private.push_deliveries where id=p_id and lease=p_lease and lease_until>clock_timestamp() for update;
 if not found then return false;end if;
 if p_outcome='unregistered' and j.state in ('sending','checking') then delete from overback_private.push_devices where id=j.device_id;return true;end if;
 if j.state='sending' then
  if p_outcome='ticket' and p_receipt is not null then
   update overback_private.push_deliveries set state='ticket',receipt_id=p_receipt,next_at=clock_timestamp()+interval '15 minutes',lease=null,lease_until=null where id=j.id;
   return true;
  elsif p_outcome in ('failed','uncertain') and p_receipt is null then
   update overback_private.push_deliveries set state=p_outcome,lease=null,lease_until=null where id=j.id;return true;
  end if;
 elsif j.state='checking' and p_receipt is null then
  if p_outcome in ('delivered','failed','uncertain') then update overback_private.push_deliveries set state=p_outcome,lease=null,lease_until=null where id=j.id;return true;
  elsif p_outcome='retry' then update overback_private.push_deliveries set state=case when attempts>=6 then 'uncertain' else 'ticket' end,next_at=clock_timestamp()+interval '15 minutes',lease=null,lease_until=null where id=j.id;return true;
  end if;
 end if;
 raise exception 'invalid_push_result' using errcode='22023';
end $fn$;
create function public.overback_claim_push_batch(p_limit integer) returns jsonb language sql volatile security invoker set search_path='' as $fn$ select overback_private.claim_push_batch(p_limit) $fn$;
create function public.overback_finish_push_attempt(p_id uuid,p_lease uuid,p_outcome text,p_receipt uuid) returns boolean language sql volatile security invoker set search_path='' as $fn$ select overback_private.finish_push_attempt(p_id,p_lease,p_outcome,p_receipt) $fn$;
revoke all on function overback_private.claim_push_batch(integer),overback_private.finish_push_attempt(uuid,uuid,text,uuid),public.overback_claim_push_batch(integer),public.overback_finish_push_attempt(uuid,uuid,text,uuid) from public,anon,authenticated;
grant usage on schema overback_private to service_role;
grant execute on function overback_private.claim_push_batch(integer),overback_private.finish_push_attempt(uuid,uuid,text,uuid),public.overback_claim_push_batch(integer),public.overback_finish_push_attempt(uuid,uuid,text,uuid) to service_role;
