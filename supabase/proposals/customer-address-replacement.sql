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
 return replacement;
end $fn$;
revoke all on function public.overback_replace_customer_address(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.overback_replace_customer_address(uuid,uuid,text,text,text) to authenticated;
