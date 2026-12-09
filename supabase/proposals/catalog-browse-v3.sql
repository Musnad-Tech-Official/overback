-- Candidate; depends on catalog-search-relevance and home-discovery-signals proposals.
-- Public ranking exposes only positions for qualifying sales, never quantities or customers.
create function overback_private.browse_sales_rank(p_region uuid)
returns table(product_id uuid,sales_position bigint) language sql stable security definer set search_path='' as $fn$
 select v.product_id,row_number() over(order by sum(l.quantity) desc,v.product_id)
 from public.customer_orders o join overback_private.delivery_outcomes d on d.order_id=o.id and d.outcome='delivered'
 join public.customer_order_lines l on l.order_id=o.id join public.catalog_variants v on v.id=l.variant_id and v.active
 join public.catalog_products p on p.id=v.product_id and p.active join public.catalog_categories c on c.id=p.category_id and c.active
 join public.pricing_regions r on r.id=o.region_id and r.active
 where o.region_id=p_region and o.status='delivered' and d.created_at>=statement_timestamp()-interval '30 days'
 and not exists(select 1 from overback_private.customer_returns rr where rr.order_id=o.id)
 and exists(select 1 from public.catalog_prices pr where pr.variant_id=v.id and pr.region_id=p_region and pr.active)
 group by v.product_id having count(distinct o.customer_id)>=3
$fn$;
create function overback_private.browse_reductions(p_region uuid)
returns table(variant_id uuid,previous_yer numeric,percent numeric) language sql stable security definer set search_path='' as $fn$
 select h.variant_id,h.previous_price,100*(h.previous_price-h.observed_price)/h.previous_price
 from overback_private.catalog_price_observations h join public.catalog_prices pr on pr.variant_id=h.variant_id and pr.region_id=h.region_id and pr.active and pr.price_yer=h.observed_price
 join public.catalog_variants v on v.id=h.variant_id and v.active join public.catalog_products p on p.id=v.product_id and p.active
 join public.catalog_categories c on c.id=p.category_id and c.active join public.pricing_regions r on r.id=h.region_id and r.active
 where h.region_id=p_region and h.observed_active and h.previous_price>h.observed_price and h.reduced_at>=statement_timestamp()-interval '30 days'
$fn$;
revoke all on function overback_private.browse_sales_rank(uuid),overback_private.browse_reductions(uuid) from public,anon,authenticated;
grant execute on function overback_private.browse_sales_rank(uuid),overback_private.browse_reductions(uuid) to anon,authenticated;

create function public.overback_browse_catalog(p_region uuid,p_currency text,p_search text default '',p_category uuid default null,p_in_stock boolean default false,p_min numeric default null,p_max numeric default null,p_brand text default null,p_color text default null,p_size text default null,p_capacity text default null,p_material text default null,p_sort text default 'new',p_offset integer default 0,p_signals boolean default false,p_reviews boolean default false)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 with base as materialized(
 select o.*,p.created_at as product_created,case when coalesce(p_search,'')='' then 1 else public.overback_catalog_search_score(o.product_name,concat_ws(' ',o.search_text,o.description,o.brand_name),p_search) end as relevance
 from public.catalog_search_offers o join public.catalog_products p on p.id=o.product_id and p.active
 where o.region_id=p_region and o.currency_code=p_currency and char_length(coalesce(p_search,''))<=100 and p_offset>=0
 and p_sort in ('new','latest','low','high','popular','rating','discount')
 and (p_category is null or o.category_id=p_category)
 ), eligible as materialized(
 select * from base where relevance>0
 and (not coalesce(p_in_stock,false) or in_stock)
 and (p_min is null or display_price::numeric>=p_min) and (p_max is null or display_price::numeric<=p_max)
 and (p_brand is null or brand_name=p_brand) and (p_color is null or color_ar=p_color)
 and (p_size is null or size_ar=p_size) and (p_capacity is null or capacity_ar=p_capacity) and (p_material is null or material_ar=p_material)
 ), variant_counts as materialized(select o.product_id,count(*) as variant_count from public.catalog_search_offers o where o.region_id=p_region and o.currency_code=p_currency and o.product_id in(select product_id from eligible) group by o.product_id), sales as materialized(select * from overback_private.browse_sales_rank(p_region) where p_signals),
 reductions as materialized(select * from overback_private.browse_reductions(p_region) where p_signals and p_currency='YER'),
 summaries as materialized(select id,case when p_reviews then public.overback_product_review_summary(id) else '{}'::jsonb end as review from (select distinct product_id as id from eligible) q),
 variants as(
 select e.*,vc.variant_count,s.sales_position,rd.previous_yer,rd.percent,(sm.review->>'average')::numeric as average_rating,(sm.review->>'count')::bigint as review_count,
 row_number() over(partition by e.product_id order by e.in_stock desc,case when p_sort='discount' then rd.percent end desc nulls last,case when p_sort='high' then e.display_price::numeric end desc nulls last,e.display_price::numeric,e.variant_id) as representative
 from eligible e join variant_counts vc on vc.product_id=e.product_id left join sales s on s.product_id=e.product_id left join reductions rd on rd.variant_id=e.variant_id left join summaries sm on sm.id=e.product_id
 ), ranked as(
 select *,row_number() over(order by
 case when p_sort='popular' then sales_position end asc nulls last,
 case when p_sort='rating' then average_rating end desc nulls last,
 case when p_sort='rating' then review_count end desc nulls last,
 case when p_sort='discount' then percent end desc nulls last,
 case when p_sort='latest' then product_created end desc nulls last,
 case when p_sort='low' then display_price::numeric end asc nulls last,
 case when p_sort='high' then display_price::numeric end desc nulls last,
 relevance desc,product_created desc,product_id) as page_order
 from variants where representative=1
 ), page as(select * from ranked where page_order>p_offset and page_order<=p_offset::bigint+24),
 facet_values as(
 select distinct x.field,x.value from base b cross join lateral(values ('brand',b.brand_name),('color',b.color_ar),('size',b.size_ar),('capacity',b.capacity_ar),('material',b.material_ar)) x(field,value)
 where b.relevance>0 and x.value is not null
 ), facet_ranked as(select field,value,row_number() over(partition by field order by value collate "C") n from facet_values)
 select jsonb_build_object(
 'total',(select count(*) from ranked),
 'rows',coalesce((select jsonb_agg(jsonb_build_object('variant_id',variant_id,'product_id',product_id,'category_id',category_id,'category_name',category_name,'product_name',product_name,'variant_name',variant_name,'brand_name',brand_name,'description',description,'image_url',image_url,'region_id',region_id,'currency_code',currency_code,'price_yer',price_yer,'display_price',display_price,'rate_id',rate_id,'in_stock',in_stock,'variant_count',variant_count,'previous_yer',previous_yer::text,'review_average',average_rating::text,'review_count',review_count::text) order by page_order) from page),'[]'::jsonb),
 'facets',jsonb_build_object(
 'brand',coalesce((select jsonb_agg(value order by n) from facet_ranked where field='brand' and n<=50),'[]'::jsonb),
 'color',coalesce((select jsonb_agg(value order by n) from facet_ranked where field='color' and n<=50),'[]'::jsonb),
 'size',coalesce((select jsonb_agg(value order by n) from facet_ranked where field='size' and n<=50),'[]'::jsonb),
 'capacity',coalesce((select jsonb_agg(value order by n) from facet_ranked where field='capacity' and n<=50),'[]'::jsonb),
 'material',coalesce((select jsonb_agg(value order by n) from facet_ranked where field='material' and n<=50),'[]'::jsonb),
 'truncated',exists(select 1 from facet_ranked where n>50),
 'min_price',(select min(display_price::numeric)::text from base where relevance>0),
 'max_price',(select max(display_price::numeric)::text from base where relevance>0)),
 'available_sorts',jsonb_build_object('popular',exists(select 1 from ranked where sales_position is not null),'rating',exists(select 1 from ranked where review_count>0),'discount',exists(select 1 from ranked where percent>0)))
$fn$;
revoke all on function public.overback_browse_catalog(uuid,text,text,uuid,boolean,numeric,numeric,text,text,text,text,text,text,integer,boolean,boolean) from public,anon,authenticated;
grant execute on function public.overback_browse_catalog(uuid,text,text,uuid,boolean,numeric,numeric,text,text,text,text,text,text,integer,boolean,boolean) to anon,authenticated;
