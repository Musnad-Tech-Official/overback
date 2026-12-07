-- Order-cohort report, not revenue, cash or profit. Amounts never combined across currencies.
create index if not exists operations_order_created_idx on public.customer_orders(created_at);
create function overback_private.order_operations_report(p_from date,p_to date)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare rows jsonb;
begin
 if not overback_private.checkout_customer() or not exists(select 1 from public.staff_memberships where user_id=auth.uid() and active and role in ('owner','admin','accountant')) then raise exception 'report_access_denied' using errcode='42501';end if;
 if p_from is null or p_to is null or p_to<p_from or p_to-p_from>89 or p_from<date '2000-01-01' or p_to>(statement_timestamp() at time zone 'Asia/Aden')::date then raise exception 'invalid_report_period' using errcode='22023';end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.currency_code,q.status,q.payment_method),'[]'::jsonb) into rows from (
 select currency_code,status,payment_method,count(*)::text as order_count,coalesce(sum(total_display),0)::text as gross_order_value
 from public.customer_orders
 where created_at>=p_from::timestamp at time zone 'Asia/Aden' and created_at<(p_to+1)::timestamp at time zone 'Asia/Aden'
 group by currency_code,status,payment_method
 )q;
 return jsonb_build_object('from',p_from::text,'to',p_to::text,'rows',rows);
end $fn$;
create function public.overback_order_operations_report(p_from date,p_to date)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.order_operations_report(p_from,p_to) $fn$;
revoke all on function overback_private.order_operations_report(date,date),public.overback_order_operations_report(date,date) from public,anon,authenticated;
grant execute on function overback_private.order_operations_report(date,date),public.overback_order_operations_report(date,date) to authenticated;
