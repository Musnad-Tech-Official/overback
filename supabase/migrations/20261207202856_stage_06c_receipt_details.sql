-- Read-only original receipt and current lot status, visible only to inventory managers.
create function overback_private.inventory_receipt_detail(p_receipt uuid,p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare result jsonb;
begin
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if p_receipt is null or p_page is null or p_page not between 0 and 10000 then raise exception 'invalid_receipt_page' using errcode='22023';end if;
 select jsonb_build_object(
  'id',r.id,'supplier_name',s.name_ar,'supplier_reference',r.supplier_reference,
  'received_at',r.received_at,'total_yer',r.total_yer::text,
  'lot_count',(select count(*)::text from public.inventory_lots l where l.receipt_id=r.id),
  'lots',coalesce((select jsonb_agg(to_jsonb(q) order by q.lot_code,q.id) from (
   select l.id,v.sku,v.name_ar,p.name_ar as product_name,l.lot_code,l.expires_on,
    l.received_quantity::text as received_quantity,l.quantity::text as current_quantity,
    l.acquisition_unit_cost_yer::text as unit_cost_yer,
    (l.received_quantity*l.acquisition_unit_cost_yer)::text as received_cost_yer
   from public.inventory_lots l join public.catalog_variants v on v.id=l.variant_id
    join public.catalog_products p on p.id=v.product_id where l.receipt_id=r.id
   order by l.lot_code,l.id limit 31 offset p_page*30
  )q),'[]'::jsonb)
 ) into result
 from public.purchase_receipts r join public.inventory_suppliers s on s.id=r.supplier_id where r.id=p_receipt;
 return result;
end $fn$;
revoke all on function overback_private.inventory_receipt_detail(uuid,integer) from public,anon,authenticated;
grant execute on function overback_private.inventory_receipt_detail(uuid,integer) to authenticated;
create function public.overback_inventory_receipt_detail(p_receipt uuid,p_page integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.inventory_receipt_detail(p_receipt,p_page) $fn$;
revoke all on function public.overback_inventory_receipt_detail(uuid,integer) from public,anon,authenticated;
grant execute on function public.overback_inventory_receipt_detail(uuid,integer) to authenticated;
