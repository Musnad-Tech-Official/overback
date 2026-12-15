-- Atomic, product-scoped regional price edits. No fallback prices or implicit deletion.
create function overback_private.save_product_prices(p_product uuid,p_rows jsonb)
returns integer language plpgsql volatile security invoker set search_path='' as $fn$
declare item jsonb;v uuid;r uuid;old_price text;new_price text;old_active boolean;current_price numeric;current_active boolean;n integer:=0;
begin
 if auth.uid() is null or not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'invalid_price_matrix' using errcode='22023';end if;
 if jsonb_array_length(p_rows) not between 1 and 200 then raise exception 'invalid_price_matrix' using errcode='22023';end if;
 perform 1 from public.catalog_products where id=p_product and archived_at is null for update;
 if not found then raise exception 'product_changed' using errcode='40001';end if;
 if (select count(distinct (value->>'variant_id',value->>'region_id')) from jsonb_array_elements(p_rows))<>jsonb_array_length(p_rows) then raise exception 'duplicate_price_cells' using errcode='22023';end if;
 for item in select value from jsonb_array_elements(p_rows) order by value->>'variant_id',value->>'region_id' loop
  if jsonb_typeof(item) is distinct from 'object' or not(item ?& array['variant_id','region_id','expected','expected_active','price']) then raise exception 'invalid_price_cell' using errcode='22023';end if;
  v:=(item->>'variant_id')::uuid;r:=(item->>'region_id')::uuid;old_price:=item->>'expected';new_price:=item->>'price';old_active:=(item->>'expected_active')::boolean;
  if new_price is null or new_price !~ '^[1-9][0-9]{0,11}$' or (old_price is not null and old_price !~ '^[1-9][0-9]{0,11}$') or ((old_price is null)<>(old_active is null)) then raise exception 'invalid_price_cell' using errcode='22023';end if;
  if not exists(select 1 from public.catalog_variants cv where cv.id=v and cv.product_id=p_product) or not exists(select 1 from public.pricing_regions pr where pr.id=r and pr.active) then raise exception 'invalid_price_scope' using errcode='22023';end if;
  select price_yer,active into current_price,current_active from public.catalog_prices where variant_id=v and region_id=r for update;
  if found then
   if current_price::text is distinct from old_price or current_active is distinct from old_active then raise exception 'price_changed' using errcode='40001';end if;
   update public.catalog_prices set price_yer=new_price::numeric where variant_id=v and region_id=r;
  else
   if old_price is not null then raise exception 'price_changed' using errcode='40001';end if;
   insert into public.catalog_prices(variant_id,region_id,price_yer,active) values(v,r,new_price::numeric,true) on conflict(variant_id,region_id) do nothing;
   if not found then raise exception 'price_changed' using errcode='40001';end if;
  end if;
  n:=n+1;
 end loop;
 return n;
end $fn$;
create function public.overback_save_product_prices(p_product uuid,p_rows jsonb) returns integer language sql volatile security invoker set search_path='' as $fn$
 select overback_private.save_product_prices(p_product,p_rows)
$fn$;
revoke all on function overback_private.save_product_prices(uuid,jsonb),public.overback_save_product_prices(uuid,jsonb) from public,anon,authenticated;
grant execute on function overback_private.save_product_prices(uuid,jsonb),public.overback_save_product_prices(uuid,jsonb) to authenticated;
