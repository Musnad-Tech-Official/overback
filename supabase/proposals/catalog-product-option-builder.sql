-- Candidate: preserve legacy option IDs, prices, stock and orders.
-- Structured combinations only; legacy free-form names remain editable.
create function overback_private.guard_structured_variant()
returns trigger language plpgsql volatile security invoker set search_path='' as $fn$
begin
 if tg_op='UPDATE' then
  if row(new.color_ar,new.size_ar,new.capacity_ar,new.material_ar) is not distinct from row(old.color_ar,old.size_ar,old.capacity_ar,old.material_ar) then return new;end if;
 end if;
 perform 1 from public.catalog_products where id=new.product_id and archived_at is null for update;
 if not found then raise exception 'product_changed' using errcode='40001';end if;
 if coalesce(new.color_ar,new.size_ar,new.capacity_ar,new.material_ar) is not null and exists(
  select 1 from public.catalog_variants v where v.product_id=new.product_id and v.id<>new.id
   and row(lower(btrim(v.color_ar)),lower(btrim(v.size_ar)),lower(btrim(v.capacity_ar)),lower(btrim(v.material_ar)))
       is not distinct from row(lower(btrim(new.color_ar)),lower(btrim(new.size_ar)),lower(btrim(new.capacity_ar)),lower(btrim(new.material_ar)))
 ) then raise exception 'duplicate_option' using errcode='23505';end if;
 return new;
end $fn$;
create trigger catalog_guard_structured_variant before insert or update of color_ar,size_ar,capacity_ar,material_ar on public.catalog_variants
 for each row execute function overback_private.guard_structured_variant();
create function overback_private.generate_product_options(p_product uuid,p_simple boolean,p_rows jsonb)
returns integer language plpgsql volatile security invoker set search_path='' as $fn$
declare item jsonb;c text;s text;a text;m text;label text;n integer:=0;
begin
 if auth.uid() is null or not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if p_simple is null or jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'invalid_options' using errcode='22023';end if;
 perform 1 from public.catalog_products where id=p_product and archived_at is null for update;
 if not found then raise exception 'product_changed' using errcode='40001';end if;
 if p_simple then
  if jsonb_array_length(p_rows)<>0 or exists(select 1 from public.catalog_variants where product_id=p_product) then raise exception 'product_already_has_options' using errcode='22023';end if;
  insert into public.catalog_variants(product_id,sku,name_ar,active) values(p_product,'SKU-'||replace(gen_random_uuid()::text,'-',''),'قياسي',true);
  return 1;
 end if;
 if jsonb_array_length(p_rows) not between 1 and 50 then raise exception 'invalid_options' using errcode='22023';end if;
 for item in select value from jsonb_array_elements(p_rows) loop
  if jsonb_typeof(item) is distinct from 'object' or not(item ?& array['color_ar','size_ar','capacity_ar','material_ar']) then raise exception 'invalid_option' using errcode='22023';end if;
  c:=nullif(btrim(item->>'color_ar'),'');s:=nullif(btrim(item->>'size_ar'),'');a:=nullif(btrim(item->>'capacity_ar'),'');m:=nullif(btrim(item->>'material_ar'),'');
  label:=concat_ws(' / ',c,s,a,m);
  if label='' or char_length(label)>120 or greatest(char_length(c),char_length(s),char_length(a),char_length(m))>80 then raise exception 'invalid_option' using errcode='22023';end if;
  insert into public.catalog_variants(product_id,sku,name_ar,active,color_ar,size_ar,capacity_ar,material_ar)
  values(p_product,'SKU-'||replace(gen_random_uuid()::text,'-',''),label,true,c,s,a,m);
  n:=n+1;
 end loop;
 return n;
end $fn$;
create function public.overback_generate_product_options(p_product uuid,p_simple boolean,p_rows jsonb)
returns integer language sql volatile security invoker set search_path='' as $fn$
 select overback_private.generate_product_options(p_product,p_simple,p_rows)
$fn$;
revoke all on function overback_private.guard_structured_variant(),overback_private.generate_product_options(uuid,boolean,jsonb),public.overback_generate_product_options(uuid,boolean,jsonb) from public,anon,authenticated;
grant execute on function overback_private.generate_product_options(uuid,boolean,jsonb),public.overback_generate_product_options(uuid,boolean,jsonb) to authenticated;
