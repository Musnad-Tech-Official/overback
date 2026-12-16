-- One consistent snapshot for the selected period and the seven-day chart.
-- Preserve the existing report's access checks, time zone and gross definition.
create function overback_private.store_overview(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare summary jsonb; trend jsonb;
begin
  summary := overback_private.order_operations_report(p_from, p_to);
  select coalesce(jsonb_agg(to_jsonb(d) order by d.day,d.currency_code),'[]'::jsonb)
    into trend
    from (
      select (created_at at time zone 'Asia/Aden')::date as day, currency_code,
        coalesce(sum(total_display) filter (where status='delivered'),0)::text as delivered_gross
      from public.customer_orders
      where created_at >= (p_to-6)::timestamp at time zone 'Asia/Aden'
        and created_at < (p_to+1)::timestamp at time zone 'Asia/Aden'
      group by 1,2
    ) d;
  return jsonb_build_object('report',summary,'trend',trend);
end $fn$;
create function public.overback_store_overview(p_from date,p_to date)
returns jsonb language sql stable security invoker set search_path='' as $fn$
  select overback_private.store_overview(p_from,p_to)
$fn$;
revoke all on function overback_private.store_overview(date,date),public.overback_store_overview(date,date) from public,anon,authenticated;
grant execute on function overback_private.store_overview(date,date),public.overback_store_overview(date,date) to authenticated;
