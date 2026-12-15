-- Candidate: preserve old import RPC for deployments without custom attributes.
create function public.overback_import_catalog_drafts_v2(p_rows jsonb)
returns integer language plpgsql volatile security invoker set search_path='' as $fn$
declare item jsonb;v jsonb;pair jsonb;product uuid;total integer:=0;custom_count integer;payload jsonb;canonical jsonb;affected integer;label text;
begin
 if auth.uid() is null or not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if jsonb_typeof(p_rows) is distinct from 'array' or octet_length(p_rows::text)>240000 then raise exception 'invalid_catalog_import' using errcode='22023';end if;
 if jsonb_array_length(p_rows) not between 1 and 30 then raise exception 'invalid_catalog_import' using errcode='22023';end if;
 for item in select value from jsonb_array_elements(p_rows) loop
  if jsonb_typeof(item) is distinct from 'object' or not item ?& array['category_id','name_ar','description','variants'] or (item-array['category_id','name_ar','description','variants'])<>'{}'::jsonb or jsonb_typeof(item->'category_id') is distinct from 'string' or jsonb_typeof(item->'name_ar') is distinct from 'string' or jsonb_typeof(item->'description') is distinct from 'string' or jsonb_typeof(item->'variants') is distinct from 'array' then raise exception 'invalid_catalog_import' using errcode='22023';end if;
  if char_length(btrim(item->>'name_ar')) not between 1 and 180 or char_length(item->>'description')>4000 or jsonb_array_length(item->'variants') not between 1 and 50 then raise exception 'invalid_catalog_import' using errcode='22023';end if;
  total:=total+jsonb_array_length(item->'variants');
  if total>100 then raise exception 'catalog_import_limit' using errcode='22023';end if;
  select count(*) into custom_count from jsonb_array_elements(item->'variants') where value ? 'custom_attributes';
  if custom_count=0 then
   perform public.overback_import_catalog_drafts(jsonb_build_array(item));
   continue;
  end if;
  if custom_count<>jsonb_array_length(item->'variants') then raise exception 'mixed_option_family' using errcode='22023';end if;
  payload:='[]'::jsonb;
  for v in select value from jsonb_array_elements(item->'variants') loop
   if jsonb_typeof(v) is distinct from 'object' or not v ?& array['name_ar','sku','barcode','custom_attributes'] or (v-array['name_ar','sku','barcode','custom_attributes'])<>'{}'::jsonb or jsonb_typeof(v->'name_ar') is distinct from 'string' or jsonb_typeof(v->'sku') is distinct from 'string' or jsonb_typeof(v->'barcode') not in ('string','null') or jsonb_typeof(v->'custom_attributes') is distinct from 'array' then raise exception 'invalid_catalog_variant' using errcode='22023';end if;
   if coalesce(v->>'sku','') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$' or ((v->>'barcode') is not null and (v->>'barcode') !~ '^[0-9A-Za-z_-]{1,64}$') then raise exception 'invalid_catalog_variant' using errcode='22023';end if;
   for pair in select value from jsonb_array_elements(v->'custom_attributes') loop
    if jsonb_typeof(pair) is distinct from 'object' or not pair ?& array['name','value'] or (pair-array['name','value'])<>'{}'::jsonb or jsonb_typeof(pair->'name') is distinct from 'string' or jsonb_typeof(pair->'value') is distinct from 'string' then raise exception 'invalid_option' using errcode='22023';end if;
   end loop;
   select string_agg(btrim(value->>'name')||': '||btrim(value->>'value'),' / ' order by ord) into label from jsonb_array_elements(v->'custom_attributes') with ordinality as entries(value,ord);
   if label is null or btrim(v->>'name_ar') is distinct from label then raise exception 'invalid_option_name' using errcode='22023';end if;
   payload:=payload||jsonb_build_array(v->'custom_attributes');
  end loop;
  insert into public.catalog_products(category_id,name_ar,description,active) values((item->>'category_id')::uuid,btrim(item->>'name_ar'),item->>'description',false) returning id into product;
  if public.overback_generate_custom_product_options(product,payload)<>custom_count then raise exception 'catalog_import_count_mismatch';end if;
  for v in select value from jsonb_array_elements(item->'variants') loop
   select jsonb_agg(jsonb_build_object('name',btrim(value->>'name'),'value',btrim(value->>'value')) order by ord) into canonical from jsonb_array_elements(v->'custom_attributes') with ordinality as entries(value,ord);
   update public.catalog_variants set sku=v->>'sku',barcode=v->>'barcode',active=false where product_id=product and custom_attributes=canonical;
   get diagnostics affected=row_count;
   if affected<>1 then raise exception 'catalog_import_count_mismatch';end if;
  end loop;
 end loop;
 return total;
end $fn$;
revoke all on function public.overback_import_catalog_drafts_v2(jsonb) from public,anon,authenticated;
grant execute on function public.overback_import_catalog_drafts_v2(jsonb) to authenticated;
