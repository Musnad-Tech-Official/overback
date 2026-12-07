-- Physical stock monitoring only: no stock, reservation, receipt or accounting mutation.
create table overback_private.inventory_reorder_settings(
 variant_id uuid primary key references public.catalog_variants(id) on delete restrict,
 reorder_quantity bigint not null check(reorder_quantity between 0 and 1000000000),
 updated_at timestamptz not null default now(),
 updated_by uuid not null
);
alter table overback_private.inventory_reorder_settings enable row level security;
revoke all on overback_private.inventory_reorder_settings from public,anon,authenticated;
create index inventory_lots_expiry_monitor on public.inventory_lots(expires_on,id) where quantity>0 and expires_on is not null;
create function overback_private.inventory_monitor(p_action text,p_page integer,p_days integer,p_variant uuid,p_threshold bigint,p_expected bigint)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); today date:=(now() at time zone 'Asia/Aden')::date; prev bigint;
begin
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if p_action='set' then
  if p_variant is null or p_threshold is not null and p_threshold not between 0 and 1000000000 then raise exception 'invalid_reorder_threshold' using errcode='22023';end if;
  perform 1 from public.catalog_variants where id=p_variant for share;
  if not found then raise exception 'variant_unavailable' using errcode='22023';end if;
  perform pg_advisory_xact_lock(hashtextextended('overback_reorder:'||p_variant::text,0));
  select reorder_quantity into prev from overback_private.inventory_reorder_settings where variant_id=p_variant;
  if prev is not distinct from p_threshold then return jsonb_build_object('state','saved');end if;
  if prev is distinct from p_expected then raise exception 'stale_reorder_threshold' using errcode='40001';end if;
  if p_threshold is null then delete from overback_private.inventory_reorder_settings where variant_id=p_variant;
  else insert into overback_private.inventory_reorder_settings(variant_id,reorder_quantity,updated_by)
   values(p_variant,p_threshold,actor) on conflict(variant_id) do update set reorder_quantity=excluded.reorder_quantity,updated_by=actor,updated_at=now();
  end if;
  return jsonb_build_object('state','saved');
 end if;
 if p_page is null or p_page not between 0 and 10000 or p_days is null or p_days not in (7,30,60,90) then raise exception 'invalid_monitor_page' using errcode='22023';end if;
 if p_action in ('low','settings') then
  return coalesce((select jsonb_agg(to_jsonb(q) order by q.sku,q.variant_id) from (
   select v.id as variant_id,v.sku,v.name_ar,p.name_ar as product_name,coalesce(b.quantity,0)::text as physical_quantity,r.reorder_quantity::text as reorder_quantity
   from public.catalog_variants v join public.catalog_products p on p.id=v.product_id
   left join public.inventory_balances b on b.variant_id=v.id
   left join overback_private.inventory_reorder_settings r on r.variant_id=v.id
   where v.active and p.active and (p_action='settings' or coalesce(b.quantity,0)=0 or (r.reorder_quantity is not null and coalesce(b.quantity,0)<=r.reorder_quantity))
   order by v.sku,v.id limit 31 offset p_page*30
  )q),'[]'::jsonb);
 elsif p_action in ('expiry','expired') then
  return coalesce((select jsonb_agg(to_jsonb(q) order by q.expires_on,q.lot_id) from (
   select l.id as lot_id,l.variant_id,v.sku,v.name_ar,p.name_ar as product_name,l.lot_code,l.expires_on,l.quantity::text as physical_quantity
   from public.inventory_lots l join public.catalog_variants v on v.id=l.variant_id join public.catalog_products p on p.id=v.product_id
   where l.quantity>0 and l.expires_on is not null and
   ((p_action='expired' and l.expires_on<today) or (p_action='expiry' and l.expires_on between today and today+p_days))
   order by l.expires_on,l.id limit 31 offset p_page*30
  )q),'[]'::jsonb);
 else raise exception 'invalid_inventory_monitor_action' using errcode='22023';end if;
end $fn$;
revoke all on function overback_private.inventory_monitor(text,integer,integer,uuid,bigint,bigint) from public,anon,authenticated;
grant execute on function overback_private.inventory_monitor(text,integer,integer,uuid,bigint,bigint) to authenticated;
create function public.overback_inventory_monitor(p_action text,p_page integer default 0,p_days integer default 30,p_variant uuid default null,p_threshold bigint default null,p_expected bigint default null)
returns jsonb language sql security invoker set search_path='' as $fn$ select overback_private.inventory_monitor(p_action,p_page,p_days,p_variant,p_threshold,p_expected) $fn$;
revoke all on function public.overback_inventory_monitor(text,integer,integer,uuid,bigint,bigint) from public,anon,authenticated;
grant execute on function public.overback_inventory_monitor(text,integer,integer,uuid,bigint,bigint) to authenticated;
