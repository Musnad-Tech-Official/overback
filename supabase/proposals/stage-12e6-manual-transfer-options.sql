-- 12E.6: only list usable linked payment destinations, not private ledger accounts.
create function overback_private.manual_transfer_destinations(p_region uuid,p_currency text)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.order_manager() then raise exception 'manual_order_access_denied' using errcode='42501';end if;
 if not exists(select 1 from public.pricing_regions where id=p_region and active) or not exists(select 1 from public.currencies where code=p_currency and enabled) then raise exception 'currency_unavailable' using errcode='22023';end if;
 return (select coalesce(jsonb_agg(to_jsonb(d) order by d.provider,d.id),'[]'::jsonb) from (
 select d.id,d.kind,d.provider,d.beneficiary,d.account_number,d.currency_code,d.region_id,d.instructions,d.active,d.logo_path
 from public.payment_destinations d join overback_private.finance_destination_links l on l.destination_id=d.id
 join overback_private.finance_subaccounts s on s.id=l.subaccount_id
 where d.active and d.currency_code=p_currency and (d.region_id is null or d.region_id=p_region)
 and s.kind=d.kind and s.currency_code=d.currency_code and overback_private.finance_account_state(s.id)='active'
 order by d.provider,d.id limit 101) d);
end $fn$;
revoke all on function overback_private.manual_transfer_destinations(uuid,text) from public,anon,authenticated;
grant execute on function overback_private.manual_transfer_destinations(uuid,text) to authenticated;
create function public.overback_manual_transfer_destinations(p_region uuid,p_currency text)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.manual_transfer_destinations(p_region,p_currency) $fn$;
revoke all on function public.overback_manual_transfer_destinations(uuid,text) from public,anon,authenticated;
grant execute on function public.overback_manual_transfer_destinations(uuid,text) to authenticated;
