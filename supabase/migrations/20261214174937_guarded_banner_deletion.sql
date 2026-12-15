-- Guarded removal of inactive marketing banners. No broad DELETE grant or storage deletion.
create function overback_private.delete_inactive_banner(p_id uuid,p_expected_title text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare b public.home_banners%rowtype;
begin
 if auth.uid() is null or not overback_private.banner_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if p_id is null or p_expected_title is null then raise exception 'invalid_banner' using errcode='22023';end if;
 select * into b from public.home_banners where id=p_id for update;
 if not found or b.active or b.title is distinct from p_expected_title then raise exception 'banner_changed' using errcode='40001';end if;
 delete from public.home_banners where id=p_id;
 return 'deleted';
end $fn$;
create function public.overback_delete_inactive_banner(p_id uuid,p_expected_title text)
returns text language sql volatile security invoker set search_path='' as $fn$
 select overback_private.delete_inactive_banner(p_id,p_expected_title)
$fn$;
revoke all on function overback_private.delete_inactive_banner(uuid,text),public.overback_delete_inactive_banner(uuid,text) from public,anon,authenticated;
grant execute on function overback_private.delete_inactive_banner(uuid,text),public.overback_delete_inactive_banner(uuid,text) to authenticated;

-- Atomic cleanup for an unpublished, never-published draft with unused options.
-- Reuse the established locking, stock/order/promotion dependency and final product guards.
create function overback_private.delete_unused_product_draft(p_id uuid,p_expected_active boolean,p_expected_archive timestamptz)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare p public.catalog_products%rowtype; v public.catalog_variants%rowtype; pr public.catalog_prices%rowtype;
begin
 if auth.uid() is null or not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if p_id is null or p_expected_active is null then raise exception 'invalid_product_action' using errcode='22023';end if;
 select * into p from public.catalog_products where id=p_id for update;
 if not found or p.active is distinct from p_expected_active or p.archived_at is distinct from p_expected_archive then raise exception 'product_changed' using errcode='40001';end if;
 if p.active or p.archived_at is not null then raise exception 'product_has_dependencies' using errcode='22023';end if;
 if exists(select 1 from public.catalog_variants where product_id=p.id) then
  if not p.cleanup_eligible or (select count(*) from public.catalog_variants where product_id=p.id)>50
   or (select count(*) from public.catalog_prices cp join public.catalog_variants cv on cv.id=cp.variant_id where cv.product_id=p.id)>1000
  then raise exception 'product_has_dependencies' using errcode='22023';end if;
  for v in select * from public.catalog_variants where product_id=p.id order by id for update loop
   if v.active then perform overback_private.catalog_option_lifecycle(p.id,v.id,null,'toggle',true,null);end if;
   for pr in select * from public.catalog_prices where variant_id=v.id order by region_id for update loop
    if pr.active then perform overback_private.catalog_option_lifecycle(p.id,v.id,pr.region_id,'toggle',true,pr.price_yer::text);end if;
    perform overback_private.catalog_option_lifecycle(p.id,v.id,pr.region_id,'delete',false,pr.price_yer::text);
   end loop;
   perform overback_private.catalog_option_lifecycle(p.id,v.id,null,'delete',false,null);
  end loop;
 end if;
 return overback_private.product_lifecycle(p.id,'delete',p_expected_active,p_expected_archive);
end $fn$;
create function public.overback_delete_unused_product_draft(p_id uuid,p_expected_active boolean,p_expected_archive timestamptz)
returns text language sql volatile security invoker set search_path='' as $fn$
 select overback_private.delete_unused_product_draft(p_id,p_expected_active,p_expected_archive)
$fn$;
revoke all on function overback_private.delete_unused_product_draft(uuid,boolean,timestamptz),public.overback_delete_unused_product_draft(uuid,boolean,timestamptz) from public,anon,authenticated;
grant execute on function overback_private.delete_unused_product_draft(uuid,boolean,timestamptz),public.overback_delete_unused_product_draft(uuid,boolean,timestamptz) to authenticated;
