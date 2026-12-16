-- Optional address label. Keep historical address rows and existing ownership policies.
alter table public.customer_addresses add column address_kind text not null default 'other' check(address_kind in ('home','work','other'));
grant insert(address_kind) on public.customer_addresses to authenticated;
create function public.overback_replace_customer_address_v2(p_address uuid,p_area uuid,p_recipient text,p_phone text,p_details text,p_kind text)
returns uuid language plpgsql volatile security invoker set search_path='' as $fn$
declare actor uuid:=auth.uid(); replacement uuid;
begin
 if actor is null or not overback_private.checkout_customer() then raise exception 'address_access_denied' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('home','work','other') then raise exception 'invalid_address_kind' using errcode='22023';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text,847201));
 if public.overback_active_checkout() is not null then raise exception 'active_checkout_exists' using errcode='22023';end if;
 update public.customer_addresses set active=false where id=p_address and user_id=actor and active;
 if not found then raise exception 'address_unavailable' using errcode='22023';end if;
 insert into public.customer_addresses(area_id,recipient,phone,details,address_kind) values(p_area,btrim(p_recipient),btrim(p_phone),btrim(p_details),p_kind) returning id into replacement;
 perform overback_private.move_address_default(actor,p_address,replacement);
 return replacement;
end $fn$;
revoke all on function public.overback_replace_customer_address_v2(uuid,uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.overback_replace_customer_address_v2(uuid,uuid,text,text,text,text) to authenticated;
