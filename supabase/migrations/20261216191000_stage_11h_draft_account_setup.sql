-- Prepare only missing cash and supplier identities from the existing catalogue.
-- No journal, balance, destination link, opening, or accounting activation.
create function overback_private.prepare_missing_finance_accounts()
returns jsonb language plpgsql volatile security definer set search_path='' as $fn$
declare c record;s record;n_cash integer:=0;n_supplier integer:=0;
begin
 if not overback_private.checkout_customer() or not exists(select 1 from public.staff_memberships where user_id=auth.uid() and role='owner' and active) then raise exception 'finance_access_denied' using errcode='42501';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'accounting_requires_read_committed' using errcode='25000';end if;
 perform pg_advisory_xact_lock(994116);
 lock table overback_private.finance_subaccounts in share row exclusive mode;
 if exists(select 1 from overback_private.accounting_cutover) or exists(select 1 from overback_private.opening_proposals) or exists(select 1 from overback_private.ledger_journals) then raise exception 'draft_setup_requires_unopened_accounts' using errcode='22023';end if;
 if (select count(*) from public.inventory_suppliers where active)>150 or (select count(*) from public.currencies where enabled)>10 then raise exception 'draft_setup_too_large' using errcode='22023';end if;
 for c in select code from public.currencies where enabled order by code for share loop
  if not exists(select 1 from overback_private.finance_subaccounts where kind='cash' and currency_code=c.code) then
   perform overback_private.register_finance_subaccount(gen_random_uuid(),'cash','صندوق '||c.code,'draft-cash-'||lower(c.code),c.code,null);
   n_cash:=n_cash+1;
  end if;
 end loop;
 for s in select id,name_ar from public.inventory_suppliers where active order by id for share loop
  if not exists(select 1 from overback_private.finance_subaccounts where kind='supplier' and currency_code='YER' and supplier_id=s.id) then
   perform overback_private.register_finance_subaccount(gen_random_uuid(),'supplier',left('مورد — '||s.name_ar,160),'draft-supplier-'||s.id::text,'YER',s.id);
   n_supplier:=n_supplier+1;
  end if;
 end loop;
 return jsonb_build_object('cash_created',n_cash,'suppliers_created',n_supplier);
end $fn$;
create function public.overback_prepare_missing_finance_accounts()
returns jsonb language sql volatile security invoker set search_path='' as $fn$ select overback_private.prepare_missing_finance_accounts() $fn$;
revoke all on function overback_private.prepare_missing_finance_accounts(),public.overback_prepare_missing_finance_accounts() from public,anon,authenticated;
grant execute on function overback_private.prepare_missing_finance_accounts(),public.overback_prepare_missing_finance_accounts() to authenticated;
