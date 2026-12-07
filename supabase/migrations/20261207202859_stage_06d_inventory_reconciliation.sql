-- Read-only consistency report. No automatic adjustments, and no financial reconciliation.
create function public.overback_inventory_reconciliation(p_page integer default 0,p_only_differences boolean default true)
returns jsonb language plpgsql stable security invoker set search_path='' as $fn$
declare result jsonb;
begin
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if p_page is null or p_page not between 0 and 10000 or p_only_differences is null then raise exception 'invalid_reconciliation_page' using errcode='22023';end if;
 with lots as (
  select variant_id,sum(quantity) as quantity from public.inventory_lots group by variant_id
 ), movements as (
  select variant_id,sum(quantity_delta) as quantity from public.inventory_movements group by variant_id
 ), quantities as (
  select v.id as variant_id,v.sku,v.name_ar,p.name_ar as product_name,
   coalesce(b.quantity,0)::numeric as balance_quantity,coalesce(l.quantity,0) as lot_quantity,coalesce(m.quantity,0) as movement_quantity
  from public.catalog_variants v join public.catalog_products p on p.id=v.product_id
  left join public.inventory_balances b on b.variant_id=v.id
  left join lots l on l.variant_id=v.id left join movements m on m.variant_id=v.id
  where b.variant_id is not null or l.variant_id is not null or m.variant_id is not null
 )
 select coalesce(jsonb_agg(to_jsonb(q) order by q.sku,q.variant_id),'[]'::jsonb) into result from (
  select variant_id,sku,name_ar,product_name,balance_quantity::text,lot_quantity::text,movement_quantity::text,
   (balance_quantity-lot_quantity)::text as lot_difference,(balance_quantity-movement_quantity)::text as movement_difference
  from quantities where not p_only_differences or balance_quantity<>lot_quantity or balance_quantity<>movement_quantity
  order by sku,variant_id limit 31 offset p_page*30
 )q;
 return result;
end $fn$;
revoke all on function public.overback_inventory_reconciliation(integer,boolean) from public,anon,authenticated;
grant execute on function public.overback_inventory_reconciliation(integer,boolean) to authenticated;
