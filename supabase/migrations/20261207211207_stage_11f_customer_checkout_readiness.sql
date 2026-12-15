-- Candidate: read-only customer checkout availability; no enablement or grant to financial data.
create function overback_private.customer_checkout_ready()
returns boolean language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 return exists(select 1 from overback_private.accounting_cutover);
end $fn$;
revoke all on function overback_private.customer_checkout_ready() from public,anon,authenticated;
grant execute on function overback_private.customer_checkout_ready() to authenticated;
create function public.overback_customer_checkout_ready()
returns boolean language sql stable security invoker set search_path='' as $fn$
 select overback_private.customer_checkout_ready()
$fn$;
revoke all on function public.overback_customer_checkout_ready() from public,anon,authenticated;
grant execute on function public.overback_customer_checkout_ready() to authenticated;
