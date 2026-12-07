-- Read-only notification feed derived from existing durable order events and staff replies.
-- Individual acknowledgements are private, never a caller-supplied notification.
create table overback_private.customer_notification_reads(
 customer_id uuid not null references auth.users(id) on delete cascade,
 event_key text not null check(event_key ~ '^(order:[0-9]{1,19}|support:[0-9a-f-]{36})$'),
 read_at timestamptz not null default clock_timestamp(),primary key(customer_id,event_key)
);
alter table overback_private.customer_notification_reads enable row level security;
revoke all on overback_private.customer_notification_reads from public,anon,authenticated;
create index if not exists notification_order_event_idx on overback_private.order_events(order_id,created_at desc,id desc);
create function overback_private.notification_inbox(p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare rows jsonb; actor uuid:=auth.uid();
begin
 if not overback_private.checkout_customer() then raise exception 'notification_access_denied' using errcode='42501';end if;
 if p_page is null or p_page not between 0 and 1000 then raise exception 'invalid_notification_page' using errcode='22023';end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc,q.event_key desc),'[]'::jsonb) into rows from (
  select e.*,r.event_key is not null as is_read from (
   select 'order:'||e.id::text event_key,'order'::text kind,o.id target_id,e.new_status status,e.created_at
   from public.customer_orders o join overback_private.order_events e on e.order_id=o.id
   where o.customer_id=actor and e.created_at>=statement_timestamp()-interval '90 days'
   union all
   select 'support:'||m.id::text,'support',t.id,'reply',m.created_at
   from overback_private.support_tickets t join overback_private.support_messages m on m.ticket_id=t.id
   where t.customer_id=actor and m.sender='staff' and m.created_at>=statement_timestamp()-interval '90 days'
  )e left join overback_private.customer_notification_reads r on r.customer_id=actor and r.event_key=e.event_key
  order by e.created_at desc,e.event_key desc limit 21 offset p_page*20
 )q;
 return rows;
end $fn$;
create function overback_private.read_notification(p_key text)
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
declare actor uuid:=auth.uid();
begin
 if not overback_private.checkout_customer() then raise exception 'notification_access_denied' using errcode='42501';end if;
 if p_key is null or p_key !~ '^(order:[0-9]{1,19}|support:[0-9a-f-]{36})$' then raise exception 'invalid_notification_key' using errcode='22023';end if;
 if not (exists(select 1 from public.customer_orders o join overback_private.order_events e on e.order_id=o.id where o.customer_id=actor and 'order:'||e.id::text=p_key and e.created_at>=statement_timestamp()-interval '90 days')
 or exists(select 1 from overback_private.support_tickets t join overback_private.support_messages m on m.ticket_id=t.id where t.customer_id=actor and m.sender='staff' and 'support:'||m.id::text=p_key and m.created_at>=statement_timestamp()-interval '90 days')) then raise exception 'notification_access_denied' using errcode='42501';end if;
 insert into overback_private.customer_notification_reads(customer_id,event_key) values(actor,p_key) on conflict do nothing;
 return true;
end $fn$;
create function public.overback_notification_inbox(p_page integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.notification_inbox(p_page) $fn$;
create function public.overback_read_notification(p_key text)
returns boolean language sql volatile security invoker set search_path='' as $fn$ select overback_private.read_notification(p_key) $fn$;
revoke all on function overback_private.notification_inbox(integer),overback_private.read_notification(text),public.overback_notification_inbox(integer),public.overback_read_notification(text) from public,anon,authenticated;
grant execute on function overback_private.notification_inbox(integer),overback_private.read_notification(text),public.overback_notification_inbox(integer),public.overback_read_notification(text) to authenticated;
