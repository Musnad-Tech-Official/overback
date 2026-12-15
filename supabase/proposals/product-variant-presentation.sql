-- Candidate: install only after isolated qualification. No inventory mutations.
alter table public.catalog_variants
 add column image_url text check(image_url is null or (char_length(image_url)<=2048 and image_url ~ '^https://[^[:space:]]+$')),
 add column color_hex text check(color_hex is null or color_hex ~ '^#[0-9A-Fa-f]{6}$');
grant insert(image_url,color_hex),update(image_url,color_hex) on public.catalog_variants to authenticated;
-- Publicly expose the allowed cart quantity (capped at 99), never warehouse totals or reservations.
create function overback_private.product_variant_presentation(p_product uuid,p_region uuid,p_currency text)
returns jsonb language sql stable security definer set search_path='' as $fn$
 select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'image_url',v.image_url,'color_hex',v.color_hex,'max_quantity',least(99,coalesce(q.available,0))) order by v.id),'[]'::jsonb)
 from public.catalog_offers o join public.catalog_variants v on v.id=o.variant_id
 left join lateral (
  select sum(greatest(l.quantity-overback_private.held_quantity(l.id),0)) available
  from public.inventory_lots l where l.variant_id=v.id and (l.expires_on is null or l.expires_on >= (statement_timestamp() at time zone 'Asia/Aden')::date)
 ) q on true
 where o.product_id=p_product and o.region_id=p_region and o.currency_code=p_currency
$fn$;
create function public.overback_product_variant_presentation(p_product uuid,p_region uuid,p_currency text)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select overback_private.product_variant_presentation(p_product,p_region,p_currency)
$fn$;
revoke all on function overback_private.product_variant_presentation(uuid,uuid,text),public.overback_product_variant_presentation(uuid,uuid,text) from public,anon,authenticated;
grant execute on function overback_private.product_variant_presentation(uuid,uuid,text),public.overback_product_variant_presentation(uuid,uuid,text) to anon,authenticated;
