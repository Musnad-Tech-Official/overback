-- Apply after the payment notification migration. No internal actor/reason data.
create function overback_private.notification_inbox_filtered(p_page integer,p_filter text,p_payments boolean)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare result jsonb;
begin
 if auth.uid() is null or not overback_private.checkout_customer() then raise exception 'notification_access_denied' using errcode='42501';end if;
 if p_page is null or p_page not between 0 and 1000 or p_filter is null or p_filter not in ('all','order','support','payment','unread') or p_payments is null then raise exception 'invalid_notification_filter' using errcode='22023';end if;
 with visible as materialized (
 select e.*,r.event_key is not null as is_read
 from overback_private.own_notification_events_v2(auth.uid()) e left join overback_private.customer_notification_reads r on r.customer_id=auth.uid() and r.event_key=e.event_key
 where r.hidden_at is null and (p_payments or e.kind<>'payment')
 ), page_rows as (
 select * from visible where p_filter='all' or (p_filter='unread' and not is_read) or kind=p_filter
 order by created_at desc,event_key desc limit 21 offset p_page*20
 )
 select jsonb_build_object('unread_count',(select count(*) from visible where not is_read),'rows',coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc,q.event_key desc) from page_rows q),'[]'::jsonb)) into result;
 return result;
end $fn$;
create function public.overback_notification_inbox_filtered(p_page integer,p_filter text,p_payments boolean)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.notification_inbox_filtered(p_page,p_filter,p_payments) $fn$;
revoke all on function overback_private.notification_inbox_filtered(integer,text,boolean),public.overback_notification_inbox_filtered(integer,text,boolean) from public,anon,authenticated;
grant execute on function overback_private.notification_inbox_filtered(integer,text,boolean),public.overback_notification_inbox_filtered(integer,text,boolean) to authenticated;
