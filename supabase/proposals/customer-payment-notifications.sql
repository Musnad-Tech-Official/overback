-- Candidate: payment lifecycle inbox events, no receipt/reference/account data exposed.
create table overback_private.payment_notification_events(
 id bigint generated always as identity primary key,order_id uuid not null references public.customer_orders(id) on delete restrict,
 status text not null check(status in ('awaiting_proof','submitted','verified','rejected','correction_requested','correction_submitted')),
 created_at timestamptz not null default clock_timestamp()
);
alter table overback_private.payment_notification_events enable row level security;
revoke all on overback_private.payment_notification_events from public,anon,authenticated;
create index payment_notification_order_idx on overback_private.payment_notification_events(order_id,created_at desc,id desc);
create function overback_private.record_payment_notification() returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if tg_table_name='order_transfers' then
  if tg_op='INSERT' or old.status is distinct from new.status then insert into overback_private.payment_notification_events(order_id,status) values(new.order_id,new.status);end if;
 else
  if tg_op='INSERT' then insert into overback_private.payment_notification_events(order_id,status) values(new.order_id,'correction_requested');
  elsif old.completed_at is null and new.completed_at is not null then insert into overback_private.payment_notification_events(order_id,status) values(new.order_id,'correction_submitted');end if;
 end if;
 return new;
end $fn$;
revoke all on function overback_private.record_payment_notification() from public,anon,authenticated;
create trigger transfer_notification after insert or update on public.order_transfers for each row execute function overback_private.record_payment_notification();
create trigger correction_notification after insert or update on overback_private.transfer_corrections for each row execute function overback_private.record_payment_notification();
alter table overback_private.customer_notification_reads drop constraint customer_notification_reads_event_key_check;
alter table overback_private.customer_notification_reads add constraint customer_notification_reads_event_key_check check(event_key ~ '^(order:[0-9]{1,19}|support:[0-9a-f-]{36}|payment:[0-9]{1,19})$');
create function overback_private.own_notification_events_v2(p_actor uuid)
returns table(event_key text,kind text,target_id uuid,status text,created_at timestamptz)
language sql stable security invoker set search_path='' as $fn$
 select 'order:'||e.id::text,'order'::text,o.id,e.new_status,e.created_at from public.customer_orders o join overback_private.order_events e on e.order_id=o.id where o.customer_id=p_actor and e.created_at>=statement_timestamp()-interval '90 days'
 union all select 'support:'||m.id::text,'support',t.id,'reply',m.created_at from overback_private.support_tickets t join overback_private.support_messages m on m.ticket_id=t.id where t.customer_id=p_actor and m.sender='staff' and m.created_at>=statement_timestamp()-interval '90 days'
 union all select 'payment:'||e.id::text,'payment',o.id,e.status,e.created_at from public.customer_orders o join overback_private.payment_notification_events e on e.order_id=o.id where o.customer_id=p_actor and e.created_at>=statement_timestamp()-interval '90 days'
$fn$;
revoke all on function overback_private.own_notification_events_v2(uuid) from public,anon,authenticated;
create function overback_private.notification_inbox_v2(p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.checkout_customer() then raise exception 'notification_access_denied' using errcode='42501';end if;
 if p_page is null or p_page not between 0 and 1000 then raise exception 'invalid_notification_page' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc,q.event_key desc) from (
 select e.*,r.event_key is not null as is_read from overback_private.own_notification_events_v2(auth.uid()) e left join overback_private.customer_notification_reads r on r.customer_id=auth.uid() and r.event_key=e.event_key
 where r.hidden_at is null order by e.created_at desc,e.event_key desc limit 21 offset p_page*20)q),'[]'::jsonb);
end $fn$;
create or replace function overback_private.read_notification(p_key text)
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
begin
 if not overback_private.checkout_customer() then raise exception 'notification_access_denied' using errcode='42501';end if;
 if p_key is null or p_key !~ '^(order:[0-9]{1,19}|support:[0-9a-f-]{36}|payment:[0-9]{1,19})$' then raise exception 'invalid_notification_key' using errcode='22023';end if;
 if not exists(select 1 from overback_private.own_notification_events_v2(auth.uid()) e where e.event_key=p_key) then raise exception 'notification_access_denied' using errcode='42501';end if;
 insert into overback_private.customer_notification_reads(customer_id,event_key) values(auth.uid(),p_key) on conflict do nothing;
 return true;
end $fn$;
create or replace function overback_private.read_all_notifications(p_user uuid)
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'notification_access_denied' using errcode='42501';end if;
 insert into overback_private.customer_notification_reads(customer_id,event_key) select p_user,e.event_key from overback_private.own_notification_events_v2(p_user)e on conflict do nothing;
 return true;
end $fn$;
create function public.overback_notification_inbox_v2(p_page integer default 0) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.notification_inbox_v2(p_page) $fn$;
revoke all on function overback_private.notification_inbox_v2(integer),public.overback_notification_inbox_v2(integer) from public,anon,authenticated;
grant execute on function overback_private.notification_inbox_v2(integer),public.overback_notification_inbox_v2(integer) to authenticated;
