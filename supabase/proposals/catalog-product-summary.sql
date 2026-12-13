-- Read-only catalog workspace aggregates. Candidate, qualify with disposable replay.
create function overback_private.catalog_product_summary(p_ids uuid[])
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if auth.uid() is null or not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if p_ids is null or cardinality(p_ids)>50 or array_position(p_ids,null::uuid) is not null then raise exception 'invalid_product_ids' using errcode='22023';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'option_count',coalesce(v.n,0),'price_min',pr.low::text,'price_max',pr.high::text,'stock_total',coalesce(v.stock,0)::text,'available',coalesce(v.available,0)::text) order by p.id)
 from public.catalog_products p
 left join lateral (
  select count(*) n,sum(coalesce(b.quantity,0)) stock,sum(case when cv.active then coalesce(l.available,0) else 0 end) available
  from public.catalog_variants cv left join public.inventory_balances b on b.variant_id=cv.id
  left join lateral (select sum(greatest(il.quantity-overback_private.held_quantity(il.id),0)) available from public.inventory_lots il where il.variant_id=cv.id and il.quantity>0 and (il.expires_on is null or il.expires_on >= (statement_timestamp() at time zone 'Asia/Aden')::date)) l on true
  where cv.product_id=p.id
 ) v on true
 left join lateral (
  select min(cp.price_yer) low,max(cp.price_yer) high from public.catalog_variants cv join public.catalog_prices cp on cp.variant_id=cv.id join public.pricing_regions r on r.id=cp.region_id where cv.product_id=p.id and cv.active and cp.active and r.active
 ) pr on true
 where p.id=any(p_ids)),'[]'::jsonb);
end $fn$;
create function public.overback_catalog_product_summary(p_ids uuid[]) returns jsonb language sql stable security invoker set search_path='' as $fn$
 select overback_private.catalog_product_summary(p_ids)
$fn$;
revoke all on function overback_private.catalog_product_summary(uuid[]),public.overback_catalog_product_summary(uuid[]) from public,anon,authenticated;
grant execute on function overback_private.catalog_product_summary(uuid[]),public.overback_catalog_product_summary(uuid[]) to authenticated;
