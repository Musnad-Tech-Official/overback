-- Candidate: qualify after home-product-sections-v2. No hosted data changes.
alter table public.catalog_products add column archived_at timestamptz,
 add constraint catalog_product_archived_inactive check(archived_at is null or not active);
create index catalog_product_archive_list on public.catalog_products(archived_at,id);
-- No ordinary client UPDATE/INSERT grant for archived_at; only the guarded RPC.
create function overback_private.product_lifecycle(p_id uuid,p_action text,p_expected_active boolean,p_expected_archive timestamptz)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare p public.catalog_products%rowtype;
begin
 if not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if p_id is null or p_expected_active is null or p_action is null or p_action not in ('publish','unpublish','archive','restore','delete') then raise exception 'invalid_product_action' using errcode='22023';end if;
 select * into p from public.catalog_products where id=p_id for update;
 if not found then raise exception 'product_missing' using errcode='22023';end if;
 if p.active is distinct from p_expected_active or p.archived_at is distinct from p_expected_archive then raise exception 'product_changed' using errcode='40001';end if;
 case p_action
 when 'publish' then
  if p.archived_at is not null then raise exception 'product_archived' using errcode='22023';end if;
  if not exists(select 1 from public.catalog_categories c where c.id=p.category_id and c.active)
   or not exists(select 1 from public.catalog_variants v join public.catalog_prices pr on pr.variant_id=v.id join public.pricing_regions r on r.id=pr.region_id where v.product_id=p.id and v.active and pr.active and r.active)
  then raise exception 'product_not_ready' using errcode='22023';end if;
  update public.catalog_products set active=true where id=p.id;
  return 'published';
 when 'unpublish' then
  if p.archived_at is not null then raise exception 'product_archived' using errcode='22023';end if;
  update public.catalog_products set active=false where id=p.id;
  return 'unpublished';
 when 'archive' then
  if p.archived_at is not null then raise exception 'product_archived' using errcode='22023';end if;
  update public.catalog_products set active=false,archived_at=clock_timestamp() where id=p.id;
  return 'archived';
 when 'restore' then
  if p.archived_at is null then raise exception 'product_changed' using errcode='40001';end if;
  update public.catalog_products set active=false,archived_at=null where id=p.id;
  return 'restored';
 when 'delete' then
  -- Physical deletion is intentionally limited to empty, unpublished drafts.
  -- Do not cascade over sellable options, inventory, orders, reviews or policies.
  if p.active or p.archived_at is not null or exists(select 1 from public.catalog_variants v where v.product_id=p.id)
   or exists(select 1 from public.home_product_sections h where p.id=any(h.product_ids))
   or exists(select 1 from public.home_banners h where h.product_id=p.id)
   or exists(select 1 from overback_private.product_reviews r where r.product_id=p.id)
   or exists(select 1 from overback_private.return_policies r where r.product_id=p.id)
  then raise exception 'product_has_dependencies' using errcode='22023';end if;
  begin
   delete from public.catalog_products where id=p.id;
  exception when foreign_key_violation then raise exception 'product_has_dependencies' using errcode='22023';end;
  return 'deleted';
 end case;
end $fn$;
create function public.overback_product_lifecycle(p_id uuid,p_action text,p_expected_active boolean,p_expected_archive timestamptz)
returns text language sql volatile security invoker set search_path='' as $fn$
 select overback_private.product_lifecycle(p_id,p_action,p_expected_active,p_expected_archive)
$fn$;
revoke all on function overback_private.product_lifecycle(uuid,text,boolean,timestamptz),public.overback_product_lifecycle(uuid,text,boolean,timestamptz) from public,anon,authenticated;
grant execute on function overback_private.product_lifecycle(uuid,text,boolean,timestamptz),public.overback_product_lifecycle(uuid,text,boolean,timestamptz) to authenticated;
