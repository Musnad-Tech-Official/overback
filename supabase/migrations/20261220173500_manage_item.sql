-- One transaction for metadata, options, regional prices and an optional receipt.
-- Invoker rights preserve staff policies and existing inventory/accounting checks.
create function public.overback_manage_item(p_request uuid,p_item jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare
 pid uuid:=(p_item->>'id')::uuid;
 vid uuid; v jsonb; cell jsonb; row_no int:=0;
 prices jsonb:='[]'; lines jsonb:='[]'; seen uuid[]:='{}';
 old public.catalog_products%rowtype;
 sku_code text; result text;
begin
 if not overback_private.catalog_manager() or auth.uid() is null then
  raise exception 'catalog_access_denied' using errcode='42501';
 end if;
 if p_request is null or jsonb_typeof(p_item->'options') is distinct from 'array'
    or jsonb_array_length(p_item->'options') not between 1 and 50 or octet_length(p_item::text)>400000 then
  raise exception 'invalid_item' using errcode='22023';
 end if;
 if pid is null then
  insert into public.catalog_products(category_id,name_ar,description,brand_name,specifications,active)
   values((p_item->>'category')::uuid,p_item->>'name',p_item->>'description',p_item->>'brand',
   array(select jsonb_array_elements_text(p_item->'specs')),false) returning id into pid;
 else
  select * into old from public.catalog_products where id=pid and archived_at is null for update;
  if not found or (to_jsonb(old) @> (p_item->'before')) is not true or
   not ((p_item->'before') ?& array['name_ar','category_id','active','description','image_url','gallery_urls','specifications','brand_name']) then
   raise exception 'item_changed' using errcode='40001';
  end if;
  update public.catalog_products set category_id=(p_item->>'category')::uuid,name_ar=p_item->>'name',
   description=p_item->>'description',brand_name=p_item->>'brand',
   specifications=array(select jsonb_array_elements_text(p_item->'specs')),
   image_url=p_item->>'image',gallery_urls=array(select jsonb_array_elements_text(p_item->'gallery'))
   where id=pid;
 end if;
 for v in select value from jsonb_array_elements(p_item->'options') loop
  row_no:=row_no+1;
  vid:=(v->>'id')::uuid;
  if vid is null then
   sku_code:='OB-'||replace(p_request::text,'-','')||'-'||row_no;
   insert into public.catalog_variants(product_id,sku,name_ar,barcode,active,color_ar,size_ar,capacity_ar,material_ar,image_url)
    values(pid,sku_code,v->>'name',v->>'barcode',true,v->>'color',v->>'size',v->>'capacity',v->>'material',v->>'image') returning id into vid;
  else
   update public.catalog_variants cv set name_ar=v->>'name',barcode=v->>'barcode',image_url=v->>'image',
    color_ar=v->>'color',size_ar=v->>'size',capacity_ar=v->>'capacity',material_ar=v->>'material',active=(v->>'active')::boolean
    where cv.id=vid and cv.product_id=pid and to_jsonb(cv) @> (v->'before') and not (vid=any(seen));
   if not found then raise exception 'option_changed' using errcode='40001';end if;
  end if;
  if v->>'id' is null and v->>'threshold' is not null then
   perform public.overback_inventory_monitor('set',0,30,vid,(v->>'threshold')::bigint,null);
  end if;
  seen:=array_append(seen,vid);
  for cell in select value from jsonb_array_elements(v->'prices') loop
   prices:=prices||jsonb_build_array(cell||jsonb_build_object('variant_id',vid));
  end loop;
  if v->>'quantity'<>'0' then
   lines:=lines||jsonb_build_array(jsonb_build_object('variant_id',vid,'quantity',v->>'quantity',
    'unit_cost_yer',v->>'cost','lot_code',coalesce(v->>'lot',p_request::text||'-'||row_no),'expires_on',v->>'expiry'));
  end if;
 end loop;
 if jsonb_array_length(prices)>0 then
  if public.overback_save_product_prices(pid,prices)<>jsonb_array_length(prices) then raise exception 'price_count';end if;
 end if;
 if jsonb_array_length(lines)>0 then
  perform public.overback_post_inventory('receive',p_request,jsonb_build_object('supplier_id',p_item->>'supplier',
    'supplier_reference',coalesce(p_item->>'reference',p_request::text),'lines',lines));
 end if;
 if p_item->>'publish'='true' and not coalesce(old.active,false) then
  result:=public.overback_product_lifecycle(pid,'publish',false,null);
  if result is distinct from 'published' then raise exception 'publication_failed';end if;
 end if;
 return pid;
end $$;
revoke all on function public.overback_manage_item(uuid,jsonb) from public,anon;
grant execute on function public.overback_manage_item(uuid,jsonb) to authenticated;
