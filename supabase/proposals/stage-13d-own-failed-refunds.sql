-- Owner-only, bounded read of failed prepaid refund status.
-- No internal ledger identities, staff notes, references or account details.
create function overback_private.my_failed_refunds(p_orders uuid[])
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.checkout_customer() then raise exception 'return_access_denied' using errcode='42501';end if;
 if p_orders is null or cardinality(p_orders)>20 or array_position(p_orders,null) is not null then raise exception 'invalid_return_orders' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.order_id) from (
 select o.id order_id,o.currency_code,s.original_amount::text amount,
 case when f.order_id is null then 'pending' else 'refunded' end status
 from public.customer_orders o join public.order_transfers t on t.order_id=o.id and t.status='verified'
 join overback_private.order_stock_issues i on i.order_id=o.id and i.returned_at is not null
 join overback_private.delivery_outcomes d on d.order_id=o.id and d.outcome='delivery_failed'
 join overback_private.ledger_journals j on j.source_type='verified_transfer' and j.source_id=o.id and j.reversal_of is null
 join overback_private.finance_subledger_lines s on s.journal_id=j.id and s.line_no=1
 left join overback_private.failed_prepaid_refunds f on f.order_id=o.id
 where o.customer_id=auth.uid() and o.id=any(p_orders) and o.status='returned_to_warehouse' and o.payment_method='manual_transfer'
 and s.original_amount=t.verified_amount and s.currency_code=o.currency_code and t.verified_amount=o.total_display
 and not exists(select 1 from overback_private.ledger_journals z where z.reversal_of=j.id or (z.source_type='order_delivery' and z.source_id=o.id))
 )q),'[]'::jsonb);
end $fn$;
revoke all on function overback_private.my_failed_refunds(uuid[]) from public,anon,authenticated;
grant execute on function overback_private.my_failed_refunds(uuid[]) to authenticated;
create function public.overback_my_failed_refunds(p_orders uuid[]) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.my_failed_refunds(p_orders) $fn$;
revoke all on function public.overback_my_failed_refunds(uuid[]) from public,anon,authenticated;
grant execute on function public.overback_my_failed_refunds(uuid[]) to authenticated;
