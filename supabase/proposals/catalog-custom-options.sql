-- Candidate only. Existing fixed attributes and variant IDs remain untouched.
alter table public.catalog_variants add column custom_attributes jsonb
 check(custom_attributes is null or jsonb_typeof(custom_attributes)='array');
-- No new direct client write grant for custom_attributes. The RPC owns creation.
create function overback_private.generate_custom_product_options(p_product uuid,p_rows jsonb)
returns integer language plpgsql volatile security definer set search_path='' as $fn$
declare item jsonb;pair jsonb;axis text;val text;names text[];expected_names text[];label text;normalized jsonb;seen jsonb[]:=array[]::jsonb[];n integer:=0;existing_count integer;existing_row jsonb;display_names text[];expected_display_names text[];
begin
 if auth.uid() is null or not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 50 then raise exception 'invalid_options' using errcode='22023';end if;
 perform 1 from public.catalog_products where id=p_product and archived_at is null and not active for update;
 if not found then raise exception 'product_changed' using errcode='40001';end if;
 select count(*) into existing_count from public.catalog_variants where product_id=p_product;
 if existing_count+jsonb_array_length(p_rows)>50 or exists(select 1 from public.catalog_variants where product_id=p_product and custom_attributes is null) then raise exception 'product_already_has_options' using errcode='40001';end if;
 for existing_row in select custom_attributes from public.catalog_variants where product_id=p_product loop
  select array_agg(value->>'name' order by ord),jsonb_agg(jsonb_build_object('name',lower(value->>'name'),'value',lower(value->>'value')) order by ord) into display_names,normalized from jsonb_array_elements(existing_row) with ordinality as entries(value,ord);
  if expected_display_names is null then expected_display_names:=display_names;end if;
  if display_names is distinct from expected_display_names then raise exception 'inconsistent_custom_axes' using errcode='40001';end if;
  seen:=array_append(seen,normalized);
 end loop;
 for item in select value from jsonb_array_elements(p_rows) loop
  if jsonb_typeof(item) is distinct from 'array' or jsonb_array_length(item) not between 1 and 4 then raise exception 'invalid_option' using errcode='22023';end if;
  names:=array[]::text[];display_names:=array[]::text[];label:='';normalized:='[]'::jsonb;
  for pair in select value from jsonb_array_elements(item) loop
   if jsonb_typeof(pair) is distinct from 'object' or jsonb_typeof(pair->'name') is distinct from 'string' or jsonb_typeof(pair->'value') is distinct from 'string' then raise exception 'invalid_option' using errcode='22023';end if;
   axis:=btrim(pair->>'name');val:=btrim(pair->>'value');
   if char_length(axis) not between 1 and 40 or char_length(val) not between 1 and 80 or axis ~ '[[:cntrl:]]' or val ~ '[[:cntrl:]]' or lower(axis)=any(names) then raise exception 'invalid_option' using errcode='22023';end if;
   names:=array_append(names,lower(axis));display_names:=array_append(display_names,axis);
   label:=concat_ws(' / ',nullif(label,''),axis||': '||val);
   normalized:=normalized||jsonb_build_array(jsonb_build_object('name',lower(axis),'value',lower(val)));
  end loop;
  if expected_names is null then expected_names:=names;end if;
  if expected_display_names is null then expected_display_names:=display_names;end if;
  if display_names is distinct from expected_display_names or names is distinct from expected_names or char_length(label)>120 then raise exception 'invalid_option' using errcode='22023';end if;
  if normalized=any(seen) then raise exception 'duplicate_option' using errcode='23505';end if;
  seen:=array_append(seen,normalized);
  insert into public.catalog_variants(product_id,sku,name_ar,active,custom_attributes)
  values(p_product,'SKU-'||replace(gen_random_uuid()::text,'-',''),label,true,
   (select jsonb_agg(jsonb_build_object('name',btrim(value->>'name'),'value',btrim(value->>'value')) order by ord) from jsonb_array_elements(item) with ordinality as entries(value,ord)));
  n:=n+1;
 end loop;
 return n;
end $fn$;
create function public.overback_generate_custom_product_options(p_product uuid,p_rows jsonb) returns integer language sql volatile security invoker set search_path='' as $fn$
 select overback_private.generate_custom_product_options(p_product,p_rows)
$fn$;
revoke all on function overback_private.generate_custom_product_options(uuid,jsonb),public.overback_generate_custom_product_options(uuid,jsonb) from public,anon,authenticated;
grant execute on function overback_private.generate_custom_product_options(uuid,jsonb),public.overback_generate_custom_product_options(uuid,jsonb) to authenticated;

-- Once the custom set exists, prevent legacy insertion or fixed-attribute edits
-- from changing its interpretation. Ordinary price/stock/visibility edits remain valid.
create function overback_private.guard_custom_option_family()
returns trigger language plpgsql volatile security invoker set search_path='' as $fn$
begin
 perform 1 from public.catalog_products where id=new.product_id and archived_at is null for update;
 if not found then raise exception 'product_changed' using errcode='40001';end if;
 if new.custom_attributes is not null then
  if coalesce(new.color_ar,new.size_ar,new.capacity_ar,new.material_ar) is not null or exists(select 1 from public.catalog_variants v where v.product_id=new.product_id and v.id<>new.id and v.custom_attributes is null) then raise exception 'mixed_option_family' using errcode='22023';end if;
 elsif exists(select 1 from public.catalog_variants v where v.product_id=new.product_id and v.id<>new.id and v.custom_attributes is not null) then raise exception 'mixed_option_family' using errcode='22023';
 end if;
 return new;
end $fn$;
create trigger catalog_guard_custom_family before insert or update of color_ar,size_ar,capacity_ar,material_ar,custom_attributes on public.catalog_variants for each row execute function overback_private.guard_custom_option_family();
revoke all on function overback_private.guard_custom_option_family() from public,anon,authenticated;
