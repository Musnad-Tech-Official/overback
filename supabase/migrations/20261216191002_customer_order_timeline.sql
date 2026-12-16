-- Expose only the customer's own order transition timestamps; never internal actors/reasons.
create function overback_private.customer_order_timeline(p_order uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare actor uuid:=auth.uid();
begin
 if not overback_private.checkout_customer() or not exists(select 1 from public.customer_orders o where o.id=p_order and o.customer_id=actor) then
  raise exception 'order_access_denied' using errcode='42501';
 end if;
 return coalesce((select jsonb_agg(jsonb_build_object('status',new_status,'created_at',created_at) order by id)
 from (select id,new_status,created_at from overback_private.order_events where order_id=p_order and new_status in ('pending_confirmation','confirmed','preparing','ready_for_dispatch','out_for_delivery','delivery_failed','delivered','returned_to_warehouse','cancelled') order by id desc limit 100) e),'[]'::jsonb);
end $fn$;
revoke all on function overback_private.customer_order_timeline(uuid) from public,anon,authenticated;
grant execute on function overback_private.customer_order_timeline(uuid) to authenticated;
create function public.overback_customer_order_timeline(p_order uuid)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select overback_private.customer_order_timeline(p_order)
$fn$;
revoke all on function public.overback_customer_order_timeline(uuid) from public,anon,authenticated;
grant execute on function public.overback_customer_order_timeline(uuid) to authenticated;
