-- Conservative cleanup: existing products have unknown publication history.
-- Only newly created, never-published drafts qualify for physical option/price removal.
alter table public.catalog_products add column cleanup_eligible boolean not null default false;
alter table public.catalog_products alter column cleanup_eligible set default true;
create function overback_private.mark_product_publication() returns trigger language plpgsql set search_path='' as $fn$
begin
 if new.active then new.cleanup_eligible:=false;
 elsif tg_op='UPDATE' then new.cleanup_eligible:=old.cleanup_eligible;
 end if;
 return new;
end $fn$;
create trigger catalog_mark_publication before insert or update on public.catalog_products for each row execute function overback_private.mark_product_publication();
revoke all on function overback_private.mark_product_publication() from public,anon,authenticated;
-- Lock variant identities referenced by coupon groups against concurrent deletion.
create or replace function overback_private.check_promotion_group_references()
returns trigger language plpgsql security invoker set search_path='' as $fn$
declare v uuid;
begin
 if not overback_private.valid_promotion_group(new.group_requirements) then raise exception 'invalid_promotion_group' using errcode='22023';end if;
 for v in select (g->>'variant_id')::uuid from jsonb_array_elements(new.group_requirements) g order by 1 loop
  perform 1 from public.catalog_variants where id=v for key share;
  if not found then raise exception 'promotion_group_variant_missing' using errcode='23503';end if;
 end loop;
 return new;
end $fn$;
create function overback_private.catalog_option_lifecycle(p_product uuid,p_variant uuid,p_region uuid,p_action text,p_expected_active boolean,p_expected_price text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare p public.catalog_products%rowtype;v public.catalog_variants%rowtype;pr public.catalog_prices%rowtype;
begin
 if auth.uid() is null or not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if p_expected_active is null or p_action is null or p_action not in ('toggle','delete') or p_product is null or p_variant is null then raise exception 'invalid_option_action' using errcode='22023';end if;
 select * into p from public.catalog_products where id=p_product and archived_at is null for update;
 if not found then raise exception 'product_changed' using errcode='40001';end if;
 select * into v from public.catalog_variants where id=p_variant and product_id=p_product for update;
 if not found then raise exception 'option_changed' using errcode='40001';end if;
 if p_region is null then
  if p_expected_price is not null or v.active is distinct from p_expected_active then raise exception 'option_changed' using errcode='40001';end if;
  if p_action='toggle' then
   update public.catalog_variants set active=not v.active where id=v.id;
   return case when v.active then 'disabled' else 'enabled' end;
  end if;
 else
  select * into pr from public.catalog_prices where variant_id=v.id and region_id=p_region for update;
  if not found or pr.active is distinct from p_expected_active or pr.price_yer::text is distinct from p_expected_price then raise exception 'option_changed' using errcode='40001';end if;
  if p_action='toggle' then
   update public.catalog_prices set active=not pr.active where variant_id=v.id and region_id=p_region;
   return case when pr.active then 'disabled' else 'enabled' end;
  end if;
 end if;
 if p.active or not p.cleanup_eligible or p_expected_active or v.active then raise exception 'option_cleanup_restricted' using errcode='22023';end if;
 -- Even zero-quantity accounting records and inactive campaigns are retained.
 if exists(select 1 from public.inventory_balances b where b.variant_id=v.id)
 or exists(select 1 from public.inventory_lots l where l.variant_id=v.id)
 or exists(select 1 from public.inventory_movements m where m.variant_id=v.id)
 or exists(select 1 from public.customer_order_lines l where l.variant_id=v.id)
 or exists(select 1 from public.promotion_campaigns c where c.group_requirements @> jsonb_build_array(jsonb_build_object('variant_id',v.id::text)))
 then raise exception 'option_has_dependencies' using errcode='22023';end if;
 if p_region is not null then
  delete from public.catalog_prices where variant_id=v.id and region_id=p_region;
 else
  if exists(select 1 from public.catalog_prices where variant_id=v.id) then raise exception 'option_has_dependencies' using errcode='22023';end if;
  begin
   delete from public.catalog_variants where id=v.id;
  exception when foreign_key_violation then raise exception 'option_has_dependencies' using errcode='22023';end;
 end if;
 return 'deleted';
end $fn$;
create function public.overback_catalog_option_lifecycle(p_product uuid,p_variant uuid,p_region uuid,p_action text,p_expected_active boolean,p_expected_price text)
returns text language sql volatile security invoker set search_path='' as $fn$
 select overback_private.catalog_option_lifecycle(p_product,p_variant,p_region,p_action,p_expected_active,p_expected_price)
$fn$;
revoke all on function overback_private.catalog_option_lifecycle(uuid,uuid,uuid,text,boolean,text),public.overback_catalog_option_lifecycle(uuid,uuid,uuid,text,boolean,text) from public,anon,authenticated;
grant execute on function overback_private.catalog_option_lifecycle(uuid,uuid,uuid,text,boolean,text),public.overback_catalog_option_lifecycle(uuid,uuid,uuid,text,boolean,text) to authenticated;
