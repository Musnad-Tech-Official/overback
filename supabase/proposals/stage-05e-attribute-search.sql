-- Public offer projection retains every existing availability, region and currency restriction.
create view public.catalog_offers_with_attributes with (security_invoker=true) as
select o.*,v.color_ar,v.size_ar,v.capacity_ar,v.material_ar
from public.catalog_offers o join public.catalog_variants v on v.id=o.variant_id;
revoke all on public.catalog_offers_with_attributes from public,anon,authenticated;
grant select on public.catalog_offers_with_attributes to anon,authenticated;

-- Facet choices from current public offers only. Bounded 50 values per field.
create function public.overback_catalog_attribute_choices(p_region uuid,p_currency text,p_category uuid default null,p_search text default '',p_in_stock boolean default false,p_min numeric default null,p_max numeric default null)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 with eligible as materialized(
 select distinct color_ar,size_ar,capacity_ar,material_ar from public.catalog_offers_with_attributes
 where region_id=p_region and currency_code=p_currency
 and (p_category is null or category_id=p_category)
 and (coalesce(p_search,'')='' or (char_length(p_search)<=120 and search_text ilike '%'||p_search||'%'))
 and (not coalesce(p_in_stock,false) or in_stock)
 and (p_min is null or price_sort>=p_min) and (p_max is null or price_sort<=p_max)
 ), vals as(
 select distinct x.field,x.value from eligible e cross join lateral(values
 ('color',e.color_ar),('size',e.size_ar),('capacity',e.capacity_ar),('material',e.material_ar)) x(field,value)
 where x.value is not null and char_length(x.value) between 1 and 80
 ), ranked as(select field,value,row_number() over(partition by field order by value collate "C") n from vals)
 select jsonb_build_object(
 'color',coalesce((select jsonb_agg(value order by n) from ranked where field='color' and n<=50),'[]'::jsonb),
 'size',coalesce((select jsonb_agg(value order by n) from ranked where field='size' and n<=50),'[]'::jsonb),
 'capacity',coalesce((select jsonb_agg(value order by n) from ranked where field='capacity' and n<=50),'[]'::jsonb),
 'material',coalesce((select jsonb_agg(value order by n) from ranked where field='material' and n<=50),'[]'::jsonb),
 'truncated',exists(select 1 from ranked where n>50))
$fn$;
revoke all on function public.overback_catalog_attribute_choices(uuid,text,uuid,text,boolean,numeric,numeric) from public,anon,authenticated;
grant execute on function public.overback_catalog_attribute_choices(uuid,text,uuid,text,boolean,numeric,numeric) to anon,authenticated;
