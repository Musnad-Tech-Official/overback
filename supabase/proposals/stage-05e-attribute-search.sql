-- Public offer projection retains every existing availability, region and currency restriction.
create view public.catalog_offers_with_attributes with (security_invoker=true) as
select o.*,v.color_ar,v.size_ar,v.capacity_ar,v.material_ar
from public.catalog_offers o join public.catalog_variants v on v.id=o.variant_id;
revoke all on public.catalog_offers_with_attributes from public,anon,authenticated;
grant select on public.catalog_offers_with_attributes to anon,authenticated;
