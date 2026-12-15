-- Candidate, not applied. Preserve existing RLS and column grants.
-- A saved-address edit replaces the active record atomically, retaining historical IDs.
create function public.overback_replace_customer_address(p_address uuid,p_area uuid,p_recipient text,p_phone text,p_details text)
returns uuid language plpgsql volatile security invoker set search_path='' as $fn$
declare actor uuid:=auth.uid(); replacement uuid;
begin
 if actor is null or not overback_private.checkout_customer() then raise exception 'address_access_denied' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text,847201));
 if public.overback_active_checkout() is not null then raise exception 'active_checkout_exists' using errcode='22023';end if;
 if not exists(select 1 from public.customer_addresses d where d.id=p_address and d.user_id=actor and d.active) then raise exception 'address_unavailable' using errcode='22023';end if;
 -- INSERT policy checks enabled area and region; all table constraints remain in force.
 update public.customer_addresses set active=false where id=p_address and user_id=actor and active;
 if not found then raise exception 'address_unavailable' using errcode='22023';end if;
 insert into public.customer_addresses(area_id,recipient,phone,details)
 values(p_area,btrim(p_recipient),btrim(p_phone),btrim(p_details)) returning id into replacement;
 perform overback_private.move_address_default(actor,p_address,replacement);
 return replacement;
end $fn$;
revoke all on function public.overback_replace_customer_address(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.overback_replace_customer_address(uuid,uuid,text,text,text) to authenticated;

-- A preference per region; no mutable address data is used for past orders.
create table overback_private.customer_address_defaults(
 user_id uuid not null references auth.users(id) on delete cascade,
 region_id uuid not null references public.pricing_regions(id) on delete cascade,
 address_id uuid not null references public.customer_addresses(id) on delete cascade,
 primary key(user_id,region_id)
);
alter table overback_private.customer_address_defaults enable row level security;
revoke all on overback_private.customer_address_defaults from public,anon,authenticated;
create function overback_private.customer_default_address(p_user uuid,p_region uuid)
returns uuid language plpgsql stable security definer set search_path='' as $fn$
declare result uuid;
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'address_access_denied' using errcode='42501';end if;
 select d.address_id into result from overback_private.customer_address_defaults d
 join public.customer_addresses a on a.id=d.address_id and a.user_id=d.user_id and a.active
 join public.delivery_areas ar on ar.id=a.area_id and ar.active and ar.region_id=d.region_id
 join public.pricing_regions r on r.id=ar.region_id and r.active
 where d.user_id=p_user and d.region_id=p_region;
 return result;
end $fn$;
create function overback_private.set_customer_default_address(p_user uuid,p_region uuid,p_address uuid)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'address_access_denied' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,847201));
 if not exists(select 1 from public.customer_addresses a join public.delivery_areas ar on ar.id=a.area_id join public.pricing_regions r on r.id=ar.region_id where a.id=p_address and a.user_id=p_user and a.active and ar.active and r.active and r.id=p_region) then raise exception 'address_unavailable' using errcode='22023';end if;
 insert into overback_private.customer_address_defaults(user_id,region_id,address_id) values(p_user,p_region,p_address)
 on conflict(user_id,region_id) do update set address_id=excluded.address_id;
 return p_address;
end $fn$;
create function public.overback_customer_default_address(p_user uuid,p_region uuid)
returns uuid language sql stable security invoker set search_path='' as $fn$ select overback_private.customer_default_address(p_user,p_region) $fn$;
create function public.overback_set_customer_default_address(p_user uuid,p_region uuid,p_address uuid)
returns uuid language sql volatile security invoker set search_path='' as $fn$ select overback_private.set_customer_default_address(p_user,p_region,p_address) $fn$;
revoke all on function overback_private.customer_default_address(uuid,uuid),overback_private.set_customer_default_address(uuid,uuid,uuid),public.overback_customer_default_address(uuid,uuid),public.overback_set_customer_default_address(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function overback_private.customer_default_address(uuid,uuid),overback_private.set_customer_default_address(uuid,uuid,uuid),public.overback_customer_default_address(uuid,uuid),public.overback_set_customer_default_address(uuid,uuid,uuid) to authenticated;
-- A replacement in the same region preserves its default atomically. The helper
-- independently checks ownership and region; it cannot alter another customer's preference.
create function overback_private.move_address_default(p_user uuid,p_old uuid,p_new uuid)
returns void language plpgsql volatile security definer set search_path='' as $fn$
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'address_access_denied' using errcode='42501';end if;
 if not exists(select 1 from public.customer_addresses a where a.id=p_old and a.user_id=p_user and not a.active) then raise exception 'address_unavailable' using errcode='22023';end if;
 update overback_private.customer_address_defaults d set address_id=p_new
 where d.user_id=p_user and d.address_id=p_old and exists(select 1 from public.customer_addresses a join public.delivery_areas ar on ar.id=a.area_id where a.id=p_new and a.user_id=p_user and a.active and ar.region_id=d.region_id);
end $fn$;
revoke all on function overback_private.move_address_default(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function overback_private.move_address_default(uuid,uuid,uuid) to authenticated;
