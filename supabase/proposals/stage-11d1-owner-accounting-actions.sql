-- Stage 11D1: narrowly scoped owner actions. Candidate, not a cutover or automatic posting.
-- Owner-only security definer facades call the previously tested internal invoker functions.
create function overback_private.owner_post_opening(p_id uuid,p_note text)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
begin
 if not overback_private.payment_manager() or not exists(select 1 from public.staff_memberships where user_id=auth.uid() and active and role='owner') then raise exception 'owner_required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(994116);
 -- The initial live launch is a clean commercial boundary. Do not invent balances for old orders.
 if not exists(select 1 from overback_private.opening_postings where proposal_id=p_id) then
  if exists(select 1 from overback_private.accounting_cutover) then raise exception 'accounting_already_enabled' using errcode='22023';end if;
  if exists(select 1 from public.customer_orders where status<>'cancelled') or exists(select 1 from public.order_transfers where status='verified') or exists(select 1 from overback_private.order_stock_issues) or exists(select 1 from overback_private.courier_collections) then raise exception 'opening_requires_clean_commercial_boundary' using errcode='22023';end if;
 end if;
 return overback_private.post_approved_opening(p_id,p_note);
end $fn$;
revoke all on function overback_private.owner_post_opening(uuid,text) from public,anon,authenticated;
grant execute on function overback_private.owner_post_opening(uuid,text) to authenticated;
create function public.overback_post_approved_opening(p_id uuid,p_note text)
returns uuid language sql volatile security invoker set search_path='' as $fn$ select overback_private.owner_post_opening(p_id,p_note) $fn$;
revoke all on function public.overback_post_approved_opening(uuid,text) from public,anon,authenticated;
grant execute on function public.overback_post_approved_opening(uuid,text) to authenticated;

create function overback_private.owner_change_finance_account_state(p_request uuid,p_account uuid,p_state text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
begin
 if not overback_private.payment_manager() or not exists(select 1 from public.staff_memberships where user_id=auth.uid() and active and role='owner') then raise exception 'owner_required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(994116);
 perform pg_advisory_xact_lock(994115);
 -- Even a disabled destination may still have an unsettled customer receipt.
 if p_state='closed' and not exists(select 1 from overback_private.finance_account_events where request_id=p_request)
 and exists(select 1 from overback_private.finance_destination_links l join public.order_transfers t on t.destination_id=l.destination_id
 join public.customer_orders o on o.id=t.order_id where l.subaccount_id=p_account and t.status in ('awaiting_proof','submitted','verified') and o.status not in ('cancelled','delivered'))
 then raise exception 'account_has_pending_transfer' using errcode='22023';end if;
 return overback_private.change_finance_account_state(p_request,p_account,p_state,p_note);
end $fn$;
revoke all on function overback_private.owner_change_finance_account_state(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function overback_private.owner_change_finance_account_state(uuid,uuid,text,text) to authenticated;
create function public.overback_change_finance_account_state(p_request uuid,p_account uuid,p_state text,p_note text)
returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.owner_change_finance_account_state(p_request,p_account,p_state,p_note) $fn$;
revoke all on function public.overback_change_finance_account_state(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.overback_change_finance_account_state(uuid,uuid,text,text) to authenticated;

-- Prevent changes to the posted inventory baseline during the opening-to-cutover gap.
-- Other order/checkout and concurrency guards are required in 11D2 before live enablement.
create or replace function overback_private.lock_inventory_accounting()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 perform pg_advisory_xact_lock(994116);
 if exists(select 1 from overback_private.opening_postings) and not exists(select 1 from overback_private.accounting_cutover) then raise exception 'accounting_cutover_pending' using errcode='22023';end if;
 return null;
end $fn$;
