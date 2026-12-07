-- Customer-owned partial return options and restart-safe submission.
-- No inventory cost, lot IDs, finance account or unrelated customer data.
create function overback_private.my_partial_return_options(p_order uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.checkout_customer() then raise exception 'return_access_denied' using errcode='42501';end if;
 if p_order is null then raise exception 'invalid_return_orders' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.variant_id) from (
 select l.variant_id,l.quantity,l.product_name,l.variant_name,l.unit_display::text unit_display
 from public.customer_orders o join public.customer_order_lines l on l.order_id=o.id
 join overback_private.delivery_outcomes d on d.order_id=o.id and d.outcome='delivered'
 join public.catalog_variants cv on cv.id=l.variant_id join public.catalog_products cp on cp.id=cv.product_id
 left join lateral(select rp.* from overback_private.return_policies rp where rp.product_id=cp.id or rp.category_id=cp.category_id order by (rp.product_id is not null) desc limit 1) p on true
 where o.id=p_order and o.customer_id=auth.uid() and o.status='delivered'
 and p.allowed is true and statement_timestamp()<=d.created_at+make_interval(days=>p.days)
 and exists(select 1 from overback_private.accounting_cutover)
 and exists(select 1 from overback_private.ledger_journals j where j.source_type='order_delivery' and j.source_id=o.id and j.reversal_of is null)
 and not exists(select 1 from overback_private.customer_returns r where r.order_id=o.id)
 and l.unit_display<(o.quote->>'products_display')::numeric
 limit 30
 )q),'[]'::jsonb);
end $fn$;
create function overback_private.request_my_partial_return(p_order uuid,p_reason text,p_lines jsonb)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare prior overback_private.customer_returns%rowtype;k uuid;
begin
 if not overback_private.checkout_customer() then raise exception 'return_access_denied' using errcode='42501';end if;
 perform overback_private.require_commercial_accounting();
 if not exists(select 1 from public.customer_orders where id=p_order and customer_id=auth.uid() and status='delivered') then raise exception 'return_access_denied' using errcode='42501';end if;
 select * into prior from overback_private.customer_returns where order_id=p_order;
 k:=coalesce(prior.id,gen_random_uuid());
 -- Shared function validates exact actor, normalized quantities, reason and kind on retry.
 return overback_private.request_partial_return(k,p_order,p_reason,p_lines);
end $fn$;
revoke all on function overback_private.my_partial_return_options(uuid) from public,anon,authenticated;
grant execute on function overback_private.my_partial_return_options(uuid) to authenticated;
create function public.overback_my_partial_return_options(p_order uuid) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.my_partial_return_options(p_order) $fn$;
revoke all on function public.overback_my_partial_return_options(uuid) from public,anon,authenticated;
grant execute on function public.overback_my_partial_return_options(uuid) to authenticated;
revoke all on function overback_private.request_my_partial_return(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function overback_private.request_my_partial_return(uuid,text,jsonb) to authenticated;
create function public.overback_request_my_partial_return(p_order uuid,p_reason text,p_lines jsonb) returns uuid language sql volatile security invoker set search_path='' as $fn$ select overback_private.request_my_partial_return(p_order,p_reason,p_lines) $fn$;
revoke all on function public.overback_request_my_partial_return(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.overback_request_my_partial_return(uuid,text,jsonb) to authenticated;
