-- Candidate. Correct draft values without changing the variant identity or historical data.
create function overback_private.correct_custom_option(p_product uuid,p_variant uuid,p_expected jsonb,p_values jsonb)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare p public.catalog_products%rowtype;v public.catalog_variants%rowtype;pair jsonb;idx integer:=0;axis text;val text;label text:='';canonical jsonb:='[]'::jsonb;normalized jsonb:='[]'::jsonb;
begin
 if auth.uid() is null or not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if p_product is null or p_variant is null or jsonb_typeof(p_expected) is distinct from 'array' or jsonb_typeof(p_values) is distinct from 'array' or jsonb_array_length(p_values) not between 1 and 4 then raise exception 'invalid_option' using errcode='22023';end if;
 select * into p from public.catalog_products where id=p_product and archived_at is null for update;
 if not found then raise exception 'product_changed' using errcode='40001';end if;
 select * into v from public.catalog_variants where id=p_variant and product_id=p_product for update;
 if not found or v.custom_attributes is null or v.custom_attributes is distinct from p_expected then raise exception 'option_changed' using errcode='40001';end if;
 if p.active or not p.cleanup_eligible then raise exception 'option_identity_retained' using errcode='22023';end if;
 if jsonb_array_length(p_values)<>jsonb_array_length(v.custom_attributes) then raise exception 'invalid_option' using errcode='22023';end if;
 if exists(select 1 from public.catalog_prices where variant_id=v.id)
 or exists(select 1 from public.inventory_balances where variant_id=v.id)
 or exists(select 1 from public.inventory_lots where variant_id=v.id)
 or exists(select 1 from public.inventory_movements where variant_id=v.id)
 or exists(select 1 from public.customer_order_lines where variant_id=v.id)
 or exists(select 1 from public.promotion_campaigns c where c.group_requirements @> jsonb_build_array(jsonb_build_object('variant_id',v.id::text)))
 then raise exception 'option_has_dependencies' using errcode='22023';end if;
 for pair in select value from jsonb_array_elements(p_values) loop
  if jsonb_typeof(pair) is distinct from 'object' or not pair ?& array['name','value'] or (pair-array['name','value'])<>'{}'::jsonb or jsonb_typeof(pair->'name') is distinct from 'string' or jsonb_typeof(pair->'value') is distinct from 'string' then raise exception 'invalid_option' using errcode='22023';end if;
  axis:=btrim(pair->>'name');val:=btrim(pair->>'value');
  if axis is distinct from (v.custom_attributes->idx->>'name') or char_length(axis) not between 1 and 40 or char_length(val) not between 1 and 80 or axis ~ '[[:cntrl:]]' or val ~ '[[:cntrl:]]' then raise exception 'invalid_option' using errcode='22023';end if;
  label:=concat_ws(' / ',nullif(label,''),axis||': '||val);
  canonical:=canonical||jsonb_build_array(jsonb_build_object('name',axis,'value',val));
  normalized:=normalized||jsonb_build_array(jsonb_build_object('name',lower(axis),'value',lower(val)));
  idx:=idx+1;
 end loop;
 if char_length(label)>120 then raise exception 'invalid_option' using errcode='22023';end if;
 if canonical=v.custom_attributes then return 'unchanged';end if;
 if exists(select 1 from public.catalog_variants other where other.product_id=p_product and other.id<>v.id and other.custom_attributes is not null and
  (select jsonb_agg(jsonb_build_object('name',lower(value->>'name'),'value',lower(value->>'value')) order by ord) from jsonb_array_elements(other.custom_attributes) with ordinality as e(value,ord))=normalized)
 then raise exception 'duplicate_option' using errcode='23505';end if;
 update public.catalog_variants set custom_attributes=canonical,name_ar=label where id=v.id;
 return 'corrected';
end $fn$;
create function public.overback_correct_custom_option(p_product uuid,p_variant uuid,p_expected jsonb,p_values jsonb)
returns text language sql volatile security invoker set search_path='' as $fn$
 select overback_private.correct_custom_option(p_product,p_variant,p_expected,p_values)
$fn$;
revoke all on function overback_private.correct_custom_option(uuid,uuid,jsonb,jsonb),public.overback_correct_custom_option(uuid,uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function overback_private.correct_custom_option(uuid,uuid,jsonb,jsonb),public.overback_correct_custom_option(uuid,uuid,jsonb,jsonb) to authenticated;
-- Prevent bypass via the legacy generic name update: custom display names derive from axes.
create function overback_private.guard_custom_option_name() returns trigger language plpgsql security invoker set search_path='' as $fn$
declare label text;
begin
 if new.custom_attributes is not null then
  select string_agg((value->>'name')||': '||(value->>'value'),' / ' order by ord) into label from jsonb_array_elements(new.custom_attributes) with ordinality as e(value,ord);
  if new.name_ar is distinct from label then raise exception 'invalid_option_name' using errcode='22023';end if;
 end if;
 return new;
end $fn$;
create trigger catalog_guard_custom_name before insert or update of name_ar,custom_attributes on public.catalog_variants for each row execute function overback_private.guard_custom_option_name();
revoke all on function overback_private.guard_custom_option_name() from public,anon,authenticated;
