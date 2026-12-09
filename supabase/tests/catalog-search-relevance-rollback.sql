reset role;
set local role anon;
do $test$
declare r record;result jsonb;
begin
 if public.overback_catalog_search_normalize('  إِلِكْتْرُونِيَّات  ')<>'الكترونيات' then raise exception 'Arabic normalization failed';end if;
 if not public.overback_catalog_search_one_edit('سماعات','سماعت') or public.overback_catalog_search_one_edit('سماعات','مطبخ') or public.overback_catalog_search_one_edit('اب','ات') then raise exception 'bounded edit mismatch';end if;
 if public.overback_catalog_search_score('سماعات لاسلكية','سماعات لاسلكية صوت','سماعات لاسلكية')<=public.overback_catalog_search_score('سماعات لاسلكية','سماعات لاسلكية صوت','سماعت') or public.overback_catalog_search_score('سماعات لاسلكية','سماعات لاسلكية صوت','سماعت')<=0 then raise exception 'relevance ordering failed';end if;
 if public.overback_catalog_search_score('سماعات','صوت مميز','مميز')<=0 or public.overback_catalog_search_score('سماعات','صوت مميز','سماعات مطبخ')<>0 then raise exception 'description or all-token matching failed';end if;
 if public.overback_catalog_search_score('سماعات','صوت','%%%')<>0 then raise exception 'punctuation-only match';end if;
 select product_name,region_id,currency_code,category_id into r from public.catalog_offers_with_attributes order by variant_id limit 1;
 if found then
  result:=public.overback_search_catalog_offers(r.region_id,r.currency_code,r.product_name,r.category_id);
  if jsonb_array_length(result)=0 or jsonb_array_length(result)>25 or exists(select 1 from jsonb_array_elements(result) x where x->>'region_id'<>r.region_id::text or x->>'currency_code'<>r.currency_code or x->>'category_id'<>r.category_id::text) then raise exception 'search result scope mismatch';end if;
  if jsonb_array_length(public.overback_search_catalog_offers('00000000-0000-0000-0000-000000000000'::uuid,r.currency_code,r.product_name))<>0 then raise exception 'unknown region leaked results';end if;
 end if;
end $test$;
reset role;
savepoint qa_brand_search;
do $test$ declare p uuid;begin
 select product_id into p from public.catalog_search_offers order by variant_id limit 1;
 if p is null then raise exception 'missing public offer fixture for brand test';end if;
 update public.catalog_products set brand_name='QABrandUnique472' where id=p;
end $test$;
set local role anon;
do $test$ declare r record;matches jsonb;begin
 select product_id,region_id,currency_code,category_id into strict r from public.catalog_search_offers where brand_name='QABrandUnique472' limit 1;
 matches:=public.overback_search_catalog_offers(r.region_id,r.currency_code,'qabrandunique472',r.category_id);
 if not exists(select 1 from jsonb_array_elements(matches) x where x->>'product_id'=r.product_id::text and x->>'brand_name'='QABrandUnique472') then raise exception 'brand search failed';end if;
 begin update public.catalog_products set brand_name='unauthorized' where id=r.product_id;raise exception 'guest brand write succeeded';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_brand_search;
release savepoint qa_brand_search;
\echo 'Arabic search normalization, bounded typo matching, relevance and public regional scope checked'
