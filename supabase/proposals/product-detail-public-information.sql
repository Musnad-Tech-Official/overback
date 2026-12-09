-- Qualification candidate. Return public product facts, not buyer, order or staff data.
create function overback_private.product_public_information(p_product uuid)
returns jsonb language sql stable security definer set search_path='' as $fn$
 select jsonb_build_object(
  'return_policy',case when rp.id is null then null else jsonb_build_object('allowed',rp.allowed,'days',rp.days,'refund_delivery',rp.refund_delivery) end,
  'ratings',(select coalesce(jsonb_agg(jsonb_build_object('rating',n,'count',(select count(*)::text from overback_private.product_reviews r where r.product_id=p.id and r.status='approved' and r.rating=n)) order by n desc),'[]'::jsonb) from generate_series(1,5) n)
 )
 from public.catalog_products p join public.catalog_categories c on c.id=p.category_id and c.active
 left join lateral (select id,allowed,days,refund_delivery from overback_private.return_policies where product_id=p.id or category_id=p.category_id order by (product_id is not null) desc limit 1) rp on true
 where p.id=p_product and p.active
$fn$;
create function public.overback_product_public_information(p_product uuid)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select overback_private.product_public_information(p_product)
$fn$;
revoke all on function overback_private.product_public_information(uuid),public.overback_product_public_information(uuid) from public,anon,authenticated;
grant execute on function overback_private.product_public_information(uuid),public.overback_product_public_information(uuid) to anon,authenticated;
