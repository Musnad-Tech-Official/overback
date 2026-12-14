-- Qualified separately against the installed baseline before hosted activation.
-- Private functions enforce active staff authorization; public wrappers are invokers.
create function overback_private.delete_unused_supplier(p_id uuid,p_expected_name text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare r public.inventory_suppliers%rowtype;
begin
 if not overback_private.catalog_manager() then raise exception 'supplier_access_denied' using errcode='42501';end if;
 if p_id is null or p_expected_name is null then raise exception 'invalid_supplier' using errcode='22023';end if;
 select * into r from public.inventory_suppliers where id=p_id for update;
 if not found or r.active or r.name_ar is distinct from p_expected_name then raise exception 'supplier_changed' using errcode='40001';end if;
 -- Fail closed if a future schema adds a cascading or nulling FK.
 if exists(select 1 from pg_catalog.pg_constraint where contype='f' and confrelid='public.inventory_suppliers'::regclass and confdeltype not in ('a','r'))
 or exists(select 1 from public.purchase_receipts where supplier_id=r.id)
 or exists(select 1 from overback_private.purchase_plans where supplier_id=r.id)
 or exists(select 1 from overback_private.supplier_returns where supplier_id=r.id)
 or exists(select 1 from overback_private.finance_subaccounts where supplier_id=r.id)
 then raise exception 'supplier_has_dependencies' using errcode='22023';end if;
 begin delete from public.inventory_suppliers where id=r.id;
 exception when foreign_key_violation then raise exception 'supplier_has_dependencies' using errcode='22023';end;
 return 'deleted';
end $fn$;
create function public.overback_delete_unused_supplier(p_id uuid,p_expected_name text)
returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.delete_unused_supplier(p_id,p_expected_name) $fn$;
create function overback_private.return_policy_rows(p_kind text,p_search text,p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.catalog_manager() then raise exception 'return_policy_access_denied' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('all','product','category') or p_search is null or char_length(p_search)>80 or p_page is null or p_page not between 0 and 10000 then raise exception 'invalid_return_policy_filter' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(r) order by r.target_name,r.id) from (
  select rp.id,case when rp.product_id is not null then 'product' else 'category' end as kind,coalesce(rp.product_id,rp.category_id) as target,coalesce(p.name_ar,c.name_ar) as target_name,rp.allowed,rp.days,rp.refund_delivery,rp.updated_at
  from overback_private.return_policies rp left join public.catalog_products p on p.id=rp.product_id left join public.catalog_categories c on c.id=rp.category_id
  where (p_kind='all' or (p_kind='product' and rp.product_id is not null) or (p_kind='category' and rp.category_id is not null))
    and (p_search='' or strpos(lower(coalesce(p.name_ar,c.name_ar)),lower(btrim(p_search)))>0)
  order by coalesce(p.name_ar,c.name_ar),rp.id limit 31 offset p_page*30
 ) r),'[]'::jsonb);
end $fn$;
create function public.overback_return_policy_rows(p_kind text,p_search text,p_page integer)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.return_policy_rows(p_kind,p_search,p_page) $fn$;
create function overback_private.save_return_policy_guarded(p_kind text,p_target uuid,p_allowed boolean,p_days integer,p_delivery boolean,p_expected timestamptz)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare v timestamptz;
begin
 if not overback_private.catalog_manager() then raise exception 'return_policy_access_denied' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('product','category') or p_target is null or p_allowed is null or p_days is null or p_delivery is null or p_days not between 0 and 90 or (p_allowed and p_days=0) or (not p_allowed and (p_days<>0 or p_delivery)) then raise exception 'invalid_return_policy' using errcode='22023';end if;
 -- Share the existing writer's transaction lock, including legacy callers.
 perform pg_advisory_xact_lock(994116);
 select updated_at into v from overback_private.return_policies where (p_kind='product' and product_id=p_target) or (p_kind='category' and category_id=p_target) for update;
 if v is distinct from p_expected then raise exception 'return_policy_changed' using errcode='40001';end if;
 return overback_private.save_return_policy(p_kind,p_target,p_allowed,p_days,p_delivery);
end $fn$;
create function public.overback_save_return_policy_guarded(p_kind text,p_target uuid,p_allowed boolean,p_days integer,p_delivery boolean,p_expected timestamptz)
returns uuid language sql volatile security invoker set search_path='' as $fn$ select overback_private.save_return_policy_guarded(p_kind,p_target,p_allowed,p_days,p_delivery,p_expected) $fn$;
create function overback_private.delete_return_policy(p_id uuid,p_expected timestamptz)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare v timestamptz;
begin
 if not overback_private.catalog_manager() then raise exception 'return_policy_access_denied' using errcode='42501';end if;
 if p_id is null or p_expected is null then raise exception 'invalid_return_policy' using errcode='22023';end if;
 perform pg_advisory_xact_lock(994116);
 select updated_at into v from overback_private.return_policies where id=p_id for update;
 if not found or v is distinct from p_expected then raise exception 'return_policy_changed' using errcode='40001';end if;
 delete from overback_private.return_policies where id=p_id;
 return 'deleted';
end $fn$;
create function public.overback_delete_return_policy(p_id uuid,p_expected timestamptz)
returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.delete_return_policy(p_id,p_expected) $fn$;
revoke all on function overback_private.delete_unused_supplier(uuid,text),public.overback_delete_unused_supplier(uuid,text),overback_private.return_policy_rows(text,text,integer),public.overback_return_policy_rows(text,text,integer),overback_private.save_return_policy_guarded(text,uuid,boolean,integer,boolean,timestamptz),public.overback_save_return_policy_guarded(text,uuid,boolean,integer,boolean,timestamptz),overback_private.delete_return_policy(uuid,timestamptz),public.overback_delete_return_policy(uuid,timestamptz) from public,anon,authenticated;
grant execute on function overback_private.delete_unused_supplier(uuid,text),public.overback_delete_unused_supplier(uuid,text),overback_private.return_policy_rows(text,text,integer),public.overback_return_policy_rows(text,text,integer),overback_private.save_return_policy_guarded(text,uuid,boolean,integer,boolean,timestamptz),public.overback_save_return_policy_guarded(text,uuid,boolean,integer,boolean,timestamptz),overback_private.delete_return_policy(uuid,timestamptz),public.overback_delete_return_policy(uuid,timestamptz) to authenticated;

-- Calculate availability using the exact lot-hold helper used by the customer catalog.
create function overback_private.inventory_availability(p_ids uuid[])
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if p_ids is null or cardinality(p_ids) not between 1 and 50 or array_position(p_ids,null) is not null then raise exception 'invalid_inventory_scope' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(r) order by r.variant_id) from (
  select b.variant_id,b.quantity::text as physical,b.stock_value_yer::text as stock_value_yer,
   a.reserved::text as reserved,(case when v.active and p.active and c.active then a.available else 0 end)::text as available,a.expired::text as expired
  from public.inventory_balances b join public.catalog_variants v on v.id=b.variant_id
  join public.catalog_products p on p.id=v.product_id join public.catalog_categories c on c.id=p.category_id
  cross join lateral (
   select coalesce(sum(x.held),0) as reserved,
    coalesce(sum(case when x.expires_on is null or x.expires_on >= (statement_timestamp() at time zone 'Asia/Aden')::date then greatest(x.quantity-x.held,0) else 0 end),0) as available,
    coalesce(sum(case when x.expires_on < (statement_timestamp() at time zone 'Asia/Aden')::date then x.quantity else 0 end),0) as expired
   from (select l.quantity,l.expires_on,overback_private.held_quantity(l.id) as held from public.inventory_lots l where l.variant_id=b.variant_id) x
  ) a where b.variant_id=any(p_ids)
 ) r),'[]'::jsonb);
end $fn$;
create function public.overback_inventory_availability(p_ids uuid[])
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.inventory_availability(p_ids) $fn$;
revoke all on function overback_private.inventory_availability(uuid[]),public.overback_inventory_availability(uuid[]) from public,anon,authenticated;
grant execute on function overback_private.inventory_availability(uuid[]),public.overback_inventory_availability(uuid[]) to authenticated;
