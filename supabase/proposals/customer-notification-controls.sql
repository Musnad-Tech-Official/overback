-- Customer inbox controls. Hide an event for its owner only; never delete an order/support event.
alter table overback_private.customer_notification_reads add column hidden_at timestamptz;
create or replace function overback_private.notification_inbox(p_page integer)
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
  where r.hidden_at is null
  order by e.created_at desc,e.event_key desc limit 21 offset p_page*20
 )q;
 return rows;
end $fn$;

create function overback_private.hide_notification(p_user uuid,p_key text)
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'notification_access_denied' using errcode='42501';end if;
 -- Existing read guard verifies the key against the owner's real, recent event.
 perform overback_private.read_notification(p_key);
 update overback_private.customer_notification_reads set hidden_at=coalesce(hidden_at,clock_timestamp()) where customer_id=p_user and event_key=p_key;
 return true;
end $fn$;
create function overback_private.read_all_notifications(p_user uuid)
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'notification_access_denied' using errcode='42501';end if;
 insert into overback_private.customer_notification_reads(customer_id,event_key)
 select p_user,e.event_key from (
  select 'order:'||e.id::text event_key from public.customer_orders o join overback_private.order_events e on e.order_id=o.id
   where o.customer_id=p_user and e.created_at>=statement_timestamp()-interval '90 days'
  union all
  select 'support:'||m.id::text from overback_private.support_tickets t join overback_private.support_messages m on m.ticket_id=t.id
   where t.customer_id=p_user and m.sender='staff' and m.created_at>=statement_timestamp()-interval '90 days'
 ) e on conflict(customer_id,event_key) do nothing;
 return true;
end $fn$;
create function public.overback_hide_notification(p_user uuid,p_key text)
returns boolean language sql volatile security invoker set search_path='' as $fn$ select overback_private.hide_notification(p_user,p_key) $fn$;
create function public.overback_read_all_notifications(p_user uuid)
returns boolean language sql volatile security invoker set search_path='' as $fn$ select overback_private.read_all_notifications(p_user) $fn$;
revoke all on function overback_private.hide_notification(uuid,text),overback_private.read_all_notifications(uuid),public.overback_hide_notification(uuid,text),public.overback_read_all_notifications(uuid) from public,anon,authenticated;
grant execute on function overback_private.hide_notification(uuid,text),overback_private.read_all_notifications(uuid),public.overback_hide_notification(uuid,text),public.overback_read_all_notifications(uuid) to authenticated;
