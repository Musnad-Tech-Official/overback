create function overback_private.courier_workspace_queue(p_view text,p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.courier_access() then raise exception 'courier_access_denied' using errcode='42501';end if;
 if p_view is null or p_view not in ('all','tasks','history','cash') or p_page is null or p_page not between 0 and 10000 then raise exception 'invalid_page' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q)) from (
  select o.id as order_id,o.status,o.address_snapshot->>'area_name' as area_name,
   case when o.status='out_for_delivery' then o.address_snapshot->>'recipient' end as recipient,
   case when o.status='out_for_delivery' then o.address_snapshot->>'phone' end as phone,
   case when o.status='out_for_delivery' then o.address_snapshot->>'details' end as details,
   o.payment_method,o.currency_code,
   (case when o.payment_method='cash_on_delivery' then o.total_display else 0 end)::text as due_at_delivery,
   c.amount::text as collected_amount, s.received_at as settled_at, d.note as outcome_note,i.issued_at
  from overback_private.order_stock_issues i join public.customer_orders o on o.id=i.order_id
  left join overback_private.delivery_outcomes d on d.order_id=o.id
  left join overback_private.courier_collections c on c.order_id=o.id
  left join overback_private.courier_settlements s on s.order_id=o.id
  where i.courier_id=auth.uid() and o.status in ('out_for_delivery','delivery_failed','delivered','returned_to_warehouse')
  and (p_view='all' or p_view='tasks' and o.status='out_for_delivery' or p_view='history' and o.status<>'out_for_delivery' or p_view='cash' and c.order_id is not null and s.order_id is null)
  order by (o.status='out_for_delivery') desc,i.issued_at desc,o.id limit 21 offset p_page*20
 )q),'[]'::jsonb);
end $fn$;
revoke all on function overback_private.courier_workspace_queue(text,integer) from public,anon,authenticated;
grant execute on function overback_private.courier_workspace_queue(text,integer) to authenticated;
create function public.overback_courier_workspace_queue(p_view text,p_page integer)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.courier_workspace_queue(p_view,p_page) $fn$;
revoke all on function public.overback_courier_workspace_queue(text,integer) from public,anon,authenticated;
grant execute on function public.overback_courier_workspace_queue(text,integer) to authenticated;

create function overback_private.courier_workspace_summary()
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.courier_access() then raise exception 'courier_access_denied' using errcode='42501';end if;
 return jsonb_build_object(
 'tasks',(select count(*)::text from overback_private.order_stock_issues i join public.customer_orders o on o.id=i.order_id where i.courier_id=auth.uid() and o.status='out_for_delivery'),
 'delivered',(select count(*)::text from overback_private.order_stock_issues i join public.customer_orders o on o.id=i.order_id where i.courier_id=auth.uid() and o.status='delivered'),
 'custody',coalesce((select jsonb_agg(to_jsonb(q) order by q.currency) from (
 select c.currency_code as currency,sum(c.amount)::text as amount from overback_private.courier_collections c
 where c.courier_id=auth.uid() and not exists(select 1 from overback_private.courier_settlements s where s.order_id=c.order_id)
 group by c.currency_code
 )q),'[]'::jsonb));
end $fn$;
revoke all on function overback_private.courier_workspace_summary() from public,anon,authenticated;
grant execute on function overback_private.courier_workspace_summary() to authenticated;
create function public.overback_courier_workspace_summary()
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.courier_workspace_summary() $fn$;
revoke all on function public.overback_courier_workspace_summary() from public,anon,authenticated;
grant execute on function public.overback_courier_workspace_summary() to authenticated;
