-- Expose display name only during active delivery; no personal phone/email or staff ID.
create function overback_private.customer_delivery_contact(p_order uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare result jsonb;
begin
 if not overback_private.checkout_customer() or not exists(select 1 from public.customer_orders where id=p_order and customer_id=auth.uid()) then raise exception 'order_access_denied' using errcode='42501';end if;
 select jsonb_build_object('assigned',true,'display_name',nullif(btrim(p.display_name),''))
 into result from public.customer_orders o join public.delivery_assignments a on a.order_id=o.id
 join public.staff_memberships m on m.user_id=a.courier_id and m.role='courier' and m.active
 left join public.customer_profiles p on p.user_id=a.courier_id
 where o.id=p_order and o.customer_id=auth.uid() and o.status='out_for_delivery';
 return result;
end $fn$;
create function public.overback_customer_delivery_contact(p_order uuid) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.customer_delivery_contact(p_order) $fn$;
revoke all on function overback_private.customer_delivery_contact(uuid),public.overback_customer_delivery_contact(uuid) from public,anon,authenticated;
grant execute on function overback_private.customer_delivery_contact(uuid),public.overback_customer_delivery_contact(uuid) to authenticated;
