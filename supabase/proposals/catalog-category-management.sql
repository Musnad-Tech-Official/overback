-- Candidate only; keep all existing category IDs and dependent records.
create function overback_private.category_summary(p_ids uuid[])
returns table(id uuid,product_count bigint,active_count bigint,has_dependencies boolean)
language plpgsql stable security definer set search_path='' as $fn$
begin
 if auth.uid() is null or not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if p_ids is null or cardinality(p_ids) not between 1 and 50 or array_position(p_ids,null::uuid) is not null then raise exception 'invalid_categories' using errcode='22023';end if;
 return query select c.id,(select count(*) from public.catalog_products p where p.category_id=c.id),
 (select count(*) from public.catalog_products p where p.category_id=c.id and p.active),
 exists(select 1 from public.catalog_products p where p.category_id=c.id)
 or exists(select 1 from public.home_banners b where b.category_id=c.id)
 or exists(select 1 from public.home_product_sections h where h.category_id=c.id)
 or exists(select 1 from overback_private.return_policies r where r.category_id=c.id)
 from public.catalog_categories c where c.id=any(p_ids);
end $fn$;
create function public.overback_category_summary(p_ids uuid[])
returns table(id uuid,product_count bigint,active_count bigint,has_dependencies boolean)
language sql stable security invoker set search_path='' as $fn$
 select * from overback_private.category_summary(p_ids)
$fn$;
create function overback_private.delete_unused_category(p_id uuid,p_expected_name text,p_expected_order integer)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare c public.catalog_categories%rowtype;
begin
 if auth.uid() is null or not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if p_id is null or p_expected_name is null or p_expected_order is null then raise exception 'invalid_category' using errcode='22023';end if;
 select * into c from public.catalog_categories where id=p_id for update;
 if not found or c.active or c.name_ar is distinct from p_expected_name or c.sort_order is distinct from p_expected_order then raise exception 'category_changed' using errcode='40001';end if;
 if exists(select 1 from public.catalog_products p where p.category_id=c.id)
 or exists(select 1 from public.home_banners b where b.category_id=c.id)
 or exists(select 1 from public.home_product_sections h where h.category_id=c.id)
 or exists(select 1 from overback_private.return_policies r where r.category_id=c.id)
 then raise exception 'category_has_dependencies' using errcode='22023';end if;
 begin delete from public.catalog_categories where id=c.id;
 exception when foreign_key_violation then raise exception 'category_has_dependencies' using errcode='22023';end;
 return 'deleted';
end $fn$;
create function public.overback_delete_unused_category(p_id uuid,p_expected_name text,p_expected_order integer)
returns text language sql volatile security invoker set search_path='' as $fn$
 select overback_private.delete_unused_category(p_id,p_expected_name,p_expected_order)
$fn$;
-- Whole-list ordering with stale snapshot detection. Existing ID and active state are untouched.
create function public.overback_reorder_categories(p_expected uuid[],p_order uuid[])
returns integer language plpgsql volatile security invoker set search_path='' as $fn$
declare actual uuid[];item uuid;i integer:=0;
begin
 if auth.uid() is null or not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if p_expected is null or p_order is null or cardinality(p_expected) not between 1 and 50 or cardinality(p_order)<>cardinality(p_expected)
 or array_position(p_order,null::uuid) is not null or array_position(p_expected,null::uuid) is not null
 or (select count(distinct x) from unnest(p_order) x)<>cardinality(p_order) or not p_order @> p_expected or not p_expected @> p_order
 then raise exception 'invalid_category_order' using errcode='22023';end if;
 -- Serialize competing order edits; no global table lock or elevated privilege.
 perform 1 from public.catalog_categories order by id for update;
 select array_agg(id order by sort_order,id) into actual from public.catalog_categories;
 if actual is distinct from p_expected then raise exception 'category_changed' using errcode='40001';end if;
 foreach item in array p_order loop
  i:=i+1;update public.catalog_categories set sort_order=i*10 where id=item;
  if not found then raise exception 'category_changed' using errcode='40001';end if;
 end loop;
 return i;
end $fn$;
revoke all on function overback_private.category_summary(uuid[]),public.overback_category_summary(uuid[]),overback_private.delete_unused_category(uuid,text,integer),public.overback_delete_unused_category(uuid,text,integer),public.overback_reorder_categories(uuid[],uuid[]) from public,anon,authenticated;
grant execute on function overback_private.category_summary(uuid[]),public.overback_category_summary(uuid[]),overback_private.delete_unused_category(uuid,text,integer),public.overback_delete_unused_category(uuid,text,integer),public.overback_reorder_categories(uuid[],uuid[]) to authenticated;
