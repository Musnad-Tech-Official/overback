-- Candidate search RPC; existing public offer projection remains the publication/price/stock boundary.
alter table public.catalog_products add column brand_name text check(brand_name is null or (char_length(brand_name) between 1 and 100 and brand_name=btrim(brand_name) and brand_name !~ '[[:cntrl:]]'));
grant insert(brand_name),update(brand_name) on public.catalog_products to authenticated;

create view public.catalog_search_offers with (security_invoker=true) as
select o.*,p.brand_name from public.catalog_offers_with_attributes o join public.catalog_products p on p.id=o.product_id where p.active;
revoke all on public.catalog_search_offers from public,anon,authenticated;
grant select on public.catalog_search_offers to anon,authenticated;
create function public.overback_catalog_search_normalize(value text)
returns text language sql immutable security invoker set search_path='' as $fn$
 select btrim(regexp_replace(translate(regexp_replace(lower(coalesce(value,'')), '[ً-ٰٟـ]', '', 'g'),'أإآٱى','ااااي'),'[^[:alnum:]ء-ي]+',' ','g'))
$fn$;

-- Bounded single-character edit or adjacent transposition for product-name tokens only.
create function public.overback_catalog_search_one_edit(a text,b text)
returns boolean language plpgsql immutable security invoker set search_path='' as $fn$
declare la integer:=char_length(a);lb integer:=char_length(b);i integer;
begin
 if a is null or b is null or least(la,lb)<4 or greatest(la,lb)>32 or abs(la-lb)>1 then return false;end if;
 for i in 1..least(la,lb) loop
  if substr(a,i,1)<>substr(b,i,1) then
   if la=lb then return substr(a,i+1)=substr(b,i+1) or (i<la and substr(a,i,1)=substr(b,i+1,1) and substr(a,i+1,1)=substr(b,i,1) and substr(a,i+2)=substr(b,i+2));end if;
   if la>lb then return substr(a,i+1)=substr(b,i);else return substr(a,i)=substr(b,i+1);end if;
  end if;
 end loop;
 return true;
end $fn$;

create function public.overback_catalog_search_score(product_name text,searchable text,query text)
returns integer language plpgsql immutable security invoker set search_path='' as $fn$
declare term text;name_text text;full_text text;needle text;points integer:=0;
begin
 if query is null or char_length(query)>100 then return 0;end if;
 needle:=public.overback_catalog_search_normalize(query);
 if needle='' then return 0;end if;
 name_text:=public.overback_catalog_search_normalize(product_name);full_text:=public.overback_catalog_search_normalize(searchable);
 if name_text=needle then return 1000;end if;
 if strpos(name_text,needle)=1 then return 800;end if;
 if strpos(name_text,needle)>0 then return 600;end if;
 for term in select distinct token from regexp_split_to_table(needle,' ') as t(token) loop
  if strpos(name_text,term)>0 then points:=points+30;
  elsif strpos(full_text,term)>0 then points:=points+10;
  elsif exists(select 1 from regexp_split_to_table(name_text,' ') as t(word) where public.overback_catalog_search_one_edit(word,term)) then points:=points+1;
  else return 0;end if;
 end loop;
 return least(points,500);
end $fn$;

create function public.overback_search_catalog_offers(p_region uuid,p_currency text,p_search text,p_category uuid default null,p_in_stock boolean default false,p_min numeric default null,p_max numeric default null,p_color text default null,p_size text default null,p_capacity text default null,p_material text default null,p_sort text default 'new',p_offset integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 with scored as materialized(
  select o.*,public.overback_catalog_search_score(o.product_name,concat_ws(' ',o.search_text,o.description,o.brand_name),p_search) as relevance
  from public.catalog_search_offers o
  where region_id=p_region and currency_code=p_currency and char_length(p_search) between 1 and 100
  and p_sort in ('new','low','high') and p_offset>=0
  and (p_category is null or category_id=p_category) and (not coalesce(p_in_stock,false) or in_stock)
  and (p_min is null or price_sort>=p_min) and (p_max is null or price_sort<=p_max)
  and (p_color is null or color_ar=p_color) and (p_size is null or size_ar=p_size)
  and (p_capacity is null or capacity_ar=p_capacity) and (p_material is null or material_ar=p_material)
 ), ranked as(
  select *,row_number() over(order by case when p_sort='low' then price_sort end asc,case when p_sort='high' then price_sort end desc,relevance desc,variant_id) as page_order
  from scored where relevance>0
 ), page as(
  select * from ranked where page_order>p_offset and page_order<=p_offset::bigint+25
 )
 select coalesce(jsonb_agg(jsonb_build_object(
  'variant_id',variant_id,'product_id',product_id,'category_id',category_id,'category_name',category_name,'product_name',product_name,
  'variant_name',variant_name,'brand_name',brand_name,'description',description,'image_url',image_url,'region_id',region_id,'currency_code',currency_code,
  'price_yer',price_yer,'display_price',display_price,'rate_id',rate_id,'in_stock',in_stock) order by page_order),'[]'::jsonb) from page
$fn$;

revoke all on function public.overback_catalog_search_normalize(text),public.overback_catalog_search_one_edit(text,text),public.overback_catalog_search_score(text,text,text),public.overback_search_catalog_offers(uuid,text,text,uuid,boolean,numeric,numeric,text,text,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.overback_catalog_search_normalize(text),public.overback_catalog_search_one_edit(text,text),public.overback_catalog_search_score(text,text,text),public.overback_search_catalog_offers(uuid,text,text,uuid,boolean,numeric,numeric,text,text,text,text,text,integer) to anon,authenticated;

create function public.overback_catalog_attribute_choices_v2(p_region uuid,p_currency text,p_category uuid default null,p_search text default '',p_in_stock boolean default false,p_min numeric default null,p_max numeric default null)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 with eligible as materialized(
 select distinct color_ar,size_ar,capacity_ar,material_ar from public.catalog_search_offers
 where region_id=p_region and currency_code=p_currency
 and (p_category is null or category_id=p_category)
 and (coalesce(p_search,'')='' or (char_length(p_search)<=100 and public.overback_catalog_search_score(product_name,concat_ws(' ',search_text,description,brand_name),p_search)>0))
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
revoke all on function public.overback_catalog_attribute_choices_v2(uuid,text,uuid,text,boolean,numeric,numeric) from public,anon,authenticated;
grant execute on function public.overback_catalog_attribute_choices_v2(uuid,text,uuid,text,boolean,numeric,numeric) to anon,authenticated;
