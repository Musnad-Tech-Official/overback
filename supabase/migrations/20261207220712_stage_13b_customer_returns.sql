-- Bounded own-order return summary. No staff or finance fields exposed.
create function overback_private.my_return_summaries(p_orders uuid[])
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.checkout_customer() then raise exception 'return_access_denied' using errcode='42501';end if;
 if p_orders is null or cardinality(p_orders)>20 or array_position(p_orders,null) is not null then raise exception 'invalid_return_orders' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.order_id) from (
 select o.id order_id,r.id return_id,o.currency_code,
 case when r.id is not null then r.refund_amount::text when e.eligible then (case when e.delivery then o.total_display else (o.quote->>'products_display')::numeric end)::text end refund_amount,
 case when r.id is null then null when f.return_id is not null then 'refunded' when i.return_id is not null then 'received' when w.approved then 'approved' when w.approved=false then 'rejected' else 'requested' end status,
 coalesce(r.id is null and e.eligible,false) eligible,
 case when r.id is not null then w.note end review_note
 from public.customer_orders o join overback_private.delivery_outcomes d on d.order_id=o.id and d.outcome='delivered'
 left join overback_private.customer_returns r on r.order_id=o.id
 left join overback_private.return_reviews w on w.return_id=r.id
 left join overback_private.return_inspections i on i.return_id=r.id
 left join overback_private.return_refunds f on f.return_id=r.id
 cross join lateral (
 select count(*)>0 and coalesce(bool_and(p.allowed is true and statement_timestamp()<=d.created_at+make_interval(days=>p.days)),false)
 and exists(select 1 from overback_private.accounting_cutover)
 and exists(select 1 from overback_private.ledger_journals j where j.source_type='order_delivery' and j.source_id=o.id and j.reversal_of is null)
 and (coalesce(bool_and(p.refund_delivery),false) or round((o.quote->>'products_display')::numeric*(o.quote->>'yer_per_unit')::numeric,6)=round(o.total_display*(o.quote->>'yer_per_unit')::numeric,6)-round((o.quote->>'delivery_display')::numeric*(o.quote->>'yer_per_unit')::numeric,6)) eligible,
 coalesce(bool_and(p.refund_delivery),false) delivery
 from public.customer_order_lines l join public.catalog_variants cv on cv.id=l.variant_id join public.catalog_products cp on cp.id=cv.product_id
 left join lateral (select rp.* from overback_private.return_policies rp where rp.product_id=cp.id or rp.category_id=cp.category_id order by (rp.product_id is not null) desc limit 1) p on true where l.order_id=o.id
 )e
 where o.customer_id=auth.uid() and o.status='delivered' and o.id=any(p_orders)
 )q),'[]'::jsonb);
end $fn$;
-- Server-generated identity, one return per order. Exact customer retry after
-- a lost response is safe even after the client restarts.
create function overback_private.request_my_return(p_order uuid,p_reason text)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare prior overback_private.customer_returns%rowtype;why text:=btrim(p_reason);
begin
 if not overback_private.checkout_customer() then raise exception 'return_access_denied' using errcode='42501';end if;
 if p_order is null or why is null or char_length(why) not between 3 and 500 then raise exception 'invalid_return' using errcode='22023';end if;
 perform overback_private.require_commercial_accounting();
 if not exists(select 1 from public.customer_orders where id=p_order and customer_id=auth.uid() and status='delivered') then raise exception 'return_access_denied' using errcode='42501';end if;
 select * into prior from overback_private.customer_returns where order_id=p_order;
 if found then
  if prior.requested_by=auth.uid() and prior.reason=why then return prior.id;end if;
  raise exception 'return_request_conflict' using errcode='22023';
 end if;
 return overback_private.request_customer_return(gen_random_uuid(),p_order,why);
end $fn$;
revoke all on function overback_private.my_return_summaries(uuid[]) from public,anon,authenticated;
grant execute on function overback_private.my_return_summaries(uuid[]) to authenticated;
create function public.overback_my_return_summaries(p_orders uuid[]) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.my_return_summaries(p_orders) $fn$;
revoke all on function public.overback_my_return_summaries(uuid[]) from public,anon,authenticated;
grant execute on function public.overback_my_return_summaries(uuid[]) to authenticated;
revoke all on function overback_private.request_my_return(uuid,text) from public,anon,authenticated;
grant execute on function overback_private.request_my_return(uuid,text) to authenticated;
create function public.overback_request_my_return(p_order uuid,p_reason text) returns uuid language sql volatile security invoker set search_path='' as $fn$ select overback_private.request_my_return(p_order,p_reason) $fn$;
revoke all on function public.overback_request_my_return(uuid,text) from public,anon,authenticated;
grant execute on function public.overback_request_my_return(uuid,text) to authenticated;
