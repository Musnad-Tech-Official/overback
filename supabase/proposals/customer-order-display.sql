-- Candidate; order identity, RLS, inventory and accounting are unchanged.
alter table public.customer_orders add column order_number integer generated always as identity (start with 1000);
alter table public.customer_orders add constraint customer_orders_number_unique unique(order_number);
revoke all on sequence public.customer_orders_order_number_seq from public,anon,authenticated;
create function overback_private.customer_order_display(p_order uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype; base jsonb; last_reason text; last_actor uuid; collected numeric;
begin
 select * into o from public.customer_orders where id=p_order and customer_id=auth.uid();
 if not found or not overback_private.checkout_customer() then raise exception 'order_access_denied' using errcode='42501';end if;
 select base_quote into base from overback_private.coupon_order_redemptions where order_id=o.id and customer_id=auth.uid();
 base:=coalesce(base,o.quote);
 if o.payment_method='cash_on_delivery' then select amount into collected from overback_private.courier_collections where order_id=o.id and currency_code=o.currency_code;end if;
 select reason,actor_id into last_reason,last_actor from overback_private.order_events where order_id=o.id and new_status=o.status order by id desc limit 1;
 return jsonb_build_object('gross_products',((base->>'products_display')::numeric(26,2))::text,'gross_delivery',((base->>'delivery_display')::numeric(26,2))::text,'discount',(((base->>'total_display')::numeric-(o.quote->>'total_display')::numeric)::numeric(26,2))::text,
 'cod_collected',case when collected is not null then collected::numeric(26,2)::text else null end,
 'public_event',case when o.status='returned_to_warehouse' and last_reason='stock_physically_returned' then 'returned' when o.status='cancelled' and last_reason='verified_prepaid_cancel' then 'prepaid_cancelled' when o.status='cancelled' and last_reason='cancel' and last_actor=o.customer_id then 'customer_cancelled' when o.status='cancelled' and last_reason='transfer_rejected_no_funds' then 'transfer_not_verified' when o.status='delivery_failed' and last_reason='courier_outcome' then 'delivery_incomplete' else null end);
end $fn$;
create function public.overback_customer_order_display(p_order uuid) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.customer_order_display(p_order) $fn$;
revoke all on function overback_private.customer_order_display(uuid),public.overback_customer_order_display(uuid) from public,anon,authenticated;
grant execute on function overback_private.customer_order_display(uuid),public.overback_customer_order_display(uuid) to authenticated;
