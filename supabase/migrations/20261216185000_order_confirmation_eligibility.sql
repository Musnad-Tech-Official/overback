-- Single read contract for the staff queue, its count and the sales detail.
-- Never trust payment/status values supplied in a composite argument.
create function overback_private.can_confirm_order(p_order uuid)
returns boolean language sql stable security definer set search_path = '' as $fn$
  select (select overback_private.order_manager()) is true and exists (
    select 1 from public.customer_orders o
    where o.id = p_order and o.status = 'pending_confirmation'
      and (o.payment_method = 'cash_on_delivery' or (
        o.payment_method = 'manual_transfer' and exists (
          select 1 from public.order_transfers t
          where t.order_id = o.id and t.status = 'verified'
        )
      ))
  )
$fn$;
revoke all on function overback_private.can_confirm_order(uuid) from public, anon, authenticated;
grant execute on function overback_private.can_confirm_order(uuid) to authenticated;

-- PostgREST computed field. Caller still reads customer_orders under RLS.
-- change_order keeps the authoritative checks under lock at write time.
create function public.overback_can_confirm(public.customer_orders)
returns boolean language sql stable security invoker set search_path = '' as $fn$
  select overback_private.can_confirm_order(($1).id)
$fn$;
revoke all on function public.overback_can_confirm(public.customer_orders) from public, anon, authenticated;
grant execute on function public.overback_can_confirm(public.customer_orders) to authenticated;
