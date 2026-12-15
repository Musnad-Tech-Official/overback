reset role;
set local role anon;
do $test$
declare f record;result jsonb;n bigint;price numeric;next_page jsonb;row_ids uuid[];
begin
 select region_id,currency_code,category_id into f from public.catalog_search_offers order by variant_id limit 1;
 if not found then raise exception 'missing browse fixture';end if;
 select count(distinct product_id) into n from public.catalog_search_offers where region_id=f.region_id and currency_code=f.currency_code and category_id=f.category_id;
 result:=public.overback_browse_catalog(f.region_id,f.currency_code,p_category=>f.category_id);
 if (result->>'total')::bigint<>n or jsonb_array_length(result->'rows')<>least(n,24) then raise exception 'product count/paging mismatch';end if;
 if exists(select 1 from jsonb_array_elements(result->'rows') x group by x->>'product_id' having count(*)>1) then raise exception 'duplicate products';end if;
 if exists(select 1 from jsonb_array_elements(result->'rows') x where x->>'region_id'<>f.region_id::text or x->>'currency_code'<>f.currency_code or x->>'category_id'<>f.category_id::text or (x->>'variant_count')::int<1) then raise exception 'browse scope mismatch';end if;
 select min(display_price::numeric) into price from public.catalog_search_offers where region_id=f.region_id and currency_code=f.currency_code and category_id=f.category_id;
 result:=public.overback_browse_catalog(f.region_id,f.currency_code,p_category=>f.category_id,p_max=>price,p_sort=>'low');
 if exists(select 1 from jsonb_array_elements(result->'rows') x where (x->>'display_price')::numeric>price) then raise exception 'display currency bound ignored';end if;
 if (result->'facets'->>'min_price')::numeric<>price then raise exception 'price bounds mismatch';end if;
 result:=public.overback_browse_catalog(f.region_id,f.currency_code,p_category=>f.category_id,p_sort=>'latest');
 next_page:=public.overback_browse_catalog(f.region_id,f.currency_code,p_category=>f.category_id,p_sort=>'latest',p_offset=>24);
 if exists(select 1 from jsonb_array_elements(result->'rows') a join jsonb_array_elements(next_page->'rows') b on a->>'product_id'=b->>'product_id') then raise exception 'overlapping pages';end if;
 if (public.overback_browse_catalog('00000000-0000-0000-0000-000000000000',f.currency_code)->>'total')::int<>0 then raise exception 'unknown region leaked catalog';end if;
 if (public.overback_browse_catalog(f.region_id,f.currency_code,p_brand=>'no-such-brand-qa-9481')->>'total')::int<>0 then raise exception 'brand filter ignored';end if;
 if (result->'available_sorts'->>'popular')::boolean or (result->'available_sorts'->>'rating')::boolean or (result->'available_sorts'->>'discount')::boolean then raise exception 'disabled signals exposed';end if;
end $test$;
reset role;
\echo 'Unified browse counts, distinct products, currency bounds, scope, brand, pagination and feature switches checked'
