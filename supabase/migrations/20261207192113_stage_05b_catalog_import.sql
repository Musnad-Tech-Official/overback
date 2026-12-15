-- Bounded, atomic draft creation; existing products and stock never updated.
create function public.overback_import_catalog_drafts(p_rows jsonb)
returns integer language plpgsql volatile security invoker set search_path='' as $fn$
declare item jsonb; v jsonb; product uuid; attr text; total integer:=0;
begin
 if not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if jsonb_typeof(p_rows) is distinct from 'array' or octet_length(p_rows::text)>240000 then raise exception 'invalid_catalog_import' using errcode='22023';end if;
 if jsonb_array_length(p_rows) not between 1 and 30 then raise exception 'invalid_catalog_import' using errcode='22023';end if;
 for item in select value from jsonb_array_elements(p_rows) loop
  if jsonb_typeof(item) is distinct from 'object' or not item ?& array['category_id','name_ar','description','variants'] or (item-array['category_id','name_ar','description','variants'])<>'{}'::jsonb or jsonb_typeof(item->'category_id') is distinct from 'string' or jsonb_typeof(item->'name_ar') is distinct from 'string' or jsonb_typeof(item->'description') is distinct from 'string' or jsonb_typeof(item->'variants') is distinct from 'array' then raise exception 'invalid_catalog_import' using errcode='22023';end if;
  if char_length(btrim(item->>'name_ar')) not between 1 and 180 or char_length(item->>'description')>4000 or jsonb_array_length(item->'variants') not between 1 and 20 then raise exception 'invalid_catalog_import' using errcode='22023';end if;
  total:=total+jsonb_array_length(item->'variants');
  if total>100 then raise exception 'catalog_import_limit' using errcode='22023';end if;
  insert into public.catalog_products(category_id,name_ar,description,active)
   values((item->>'category_id')::uuid,btrim(item->>'name_ar'),item->>'description',false) returning id into product;
  for v in select value from jsonb_array_elements(item->'variants') loop
   if jsonb_typeof(v) is distinct from 'object' or not v ?& array['name_ar','sku','barcode'] or (v-array['name_ar','sku','barcode','color_ar','size_ar','capacity_ar','material_ar'])<>'{}'::jsonb or jsonb_typeof(v->'name_ar') is distinct from 'string' or jsonb_typeof(v->'sku') is distinct from 'string' or jsonb_typeof(v->'barcode') not in ('string','null') then raise exception 'invalid_catalog_import' using errcode='22023';end if;
   if char_length(btrim(v->>'name_ar')) not between 1 and 120 or coalesce(v->>'sku','') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$' or ((v->>'barcode') is not null and (v->>'barcode') !~ '^[0-9A-Za-z_-]{1,64}$') then raise exception 'invalid_catalog_variant' using errcode='22023';end if;
   foreach attr in array array['color_ar','size_ar','capacity_ar','material_ar'] loop
    if v ? attr and (jsonb_typeof(v->attr) not in ('string','null') or (jsonb_typeof(v->attr)='string' and char_length(btrim(v->>attr)) not between 1 and 80)) then raise exception 'invalid_catalog_variant_attribute' using errcode='22023';end if;
   end loop;
   insert into public.catalog_variants(product_id,name_ar,sku,barcode,active,color_ar,size_ar,capacity_ar,material_ar)
    values(product,btrim(v->>'name_ar'),v->>'sku',v->>'barcode',false,btrim(v->>'color_ar'),btrim(v->>'size_ar'),btrim(v->>'capacity_ar'),btrim(v->>'material_ar'));
  end loop;
 end loop;
 return total;
end $fn$;
revoke all on function public.overback_import_catalog_drafts(jsonb) from public,anon,authenticated;
grant execute on function public.overback_import_catalog_drafts(jsonb) to authenticated;
