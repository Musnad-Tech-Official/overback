-- Stage 11B1 candidate: financial subaccount identities and opening reconciliation read model.
-- No balances are posted and no business-event hooks are enabled by this migration.
create table overback_private.finance_subaccounts(
 id uuid primary key,
 kind text not null check(kind in ('cash','bank','wallet','supplier')),
 label text not null check(char_length(btrim(label)) between 1 and 160),
 identity_key text not null check(identity_key ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$'),
 currency_code text not null references public.currencies(code) on delete restrict,
 supplier_id uuid references public.inventory_suppliers(id) on delete restrict,
 control_code text generated always as (case when kind='cash' then '1100' when kind='supplier' then '2100' else '1110' end) stored references overback_private.ledger_accounts(code) on delete restrict,
 created_by uuid not null,
 created_at timestamptz not null default clock_timestamp(),
 check((kind='supplier')=(supplier_id is not null))
);
create unique index finance_subaccount_identity on overback_private.finance_subaccounts(kind,lower(identity_key),currency_code);
create unique index finance_subaccount_supplier_currency on overback_private.finance_subaccounts(supplier_id,currency_code) where supplier_id is not null;
alter table overback_private.finance_subaccounts enable row level security;
revoke all on overback_private.finance_subaccounts from public,anon,authenticated;
create trigger finance_subaccount_identity_immutable before update or delete on overback_private.finance_subaccounts for each row execute function overback_private.ledger_immutable();

create function overback_private.register_finance_subaccount(p_id uuid,p_kind text,p_label text,p_identity_key text,p_currency text,p_supplier uuid default null)
returns uuid language plpgsql security definer set search_path='' as $fn$
declare prior overback_private.finance_subaccounts%rowtype;
begin
 if not overback_private.payment_manager() then raise exception 'finance_access_denied' using errcode='42501';end if;
 if p_id is null or p_kind is null or p_kind not in ('cash','bank','wallet','supplier') or p_label is null or char_length(btrim(p_label)) not between 1 and 160 or p_identity_key is null or p_identity_key !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$' or p_currency is null or (p_kind='supplier')<>(p_supplier is not null) then raise exception 'invalid_subaccount' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('finance-subaccount:'||p_id::text,994114));
 select * into prior from overback_private.finance_subaccounts where id=p_id;
 if found then
  if prior.kind<>p_kind or prior.label<>btrim(p_label) or prior.identity_key<>lower(p_identity_key) or prior.currency_code<>p_currency or prior.supplier_id is distinct from p_supplier then raise exception 'subaccount_request_conflict' using errcode='22023';end if;
  return prior.id;
 end if;
 if not exists(select 1 from public.currencies where code=p_currency and enabled) then raise exception 'currency_unavailable' using errcode='22023';end if;
 if p_supplier is not null and not exists(select 1 from public.inventory_suppliers where id=p_supplier and active) then raise exception 'supplier_unavailable' using errcode='22023';end if;
 insert into overback_private.finance_subaccounts(id,kind,label,identity_key,currency_code,supplier_id,created_by)
 values(p_id,p_kind,btrim(p_label),lower(p_identity_key),p_currency,p_supplier,auth.uid());
 return p_id;
end $fn$;
revoke all on function overback_private.register_finance_subaccount(uuid,text,text,text,text,uuid) from public,anon,authenticated;
grant execute on function overback_private.register_finance_subaccount(uuid,text,text,text,text,uuid) to authenticated;
create function public.overback_register_finance_subaccount(p_id uuid,p_kind text,p_label text,p_identity_key text,p_currency text,p_supplier uuid default null)
returns uuid language sql security invoker set search_path='' as $fn$ select overback_private.register_finance_subaccount(p_id,p_kind,p_label,p_identity_key,p_currency,p_supplier) $fn$;
revoke all on function public.overback_register_finance_subaccount(uuid,text,text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.overback_register_finance_subaccount(uuid,text,text,text,text,uuid) to authenticated;

create function overback_private.finance_subaccount_page(p_page integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.payment_manager() then raise exception 'finance_access_denied' using errcode='42501';end if;
 if p_page is null or p_page<0 or p_page>10000 then raise exception 'invalid_page' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.kind,q.label,q.id) from (
 select id,kind,label,identity_key,currency_code,supplier_id,control_code,created_at from overback_private.finance_subaccounts order by kind,label,id limit 51 offset p_page*50
 ) q),'[]'::jsonb);
end $fn$;
revoke all on function overback_private.finance_subaccount_page(integer) from public,anon,authenticated;
grant execute on function overback_private.finance_subaccount_page(integer) to authenticated;
create function public.overback_finance_subaccounts(p_page integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.finance_subaccount_page(p_page) $fn$;
revoke all on function public.overback_finance_subaccounts(integer) from public,anon,authenticated;
grant execute on function public.overback_finance_subaccounts(integer) to authenticated;

-- Read-only reconciliation source, not a balance assertion or opening approval.
create function overback_private.opening_reconciliation_preview()
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.payment_manager() then raise exception 'finance_access_denied' using errcode='42501';end if;
 return jsonb_build_object(
 'currency','YER',
 'inventory_value_yer',(select coalesce(sum(stock_value_yer),0)::text from public.inventory_balances),
 'inventory_rows',(select count(*)::text from public.inventory_balances),
 'purchase_receipt_count',(select count(*)::text from public.purchase_receipts),
 'journal_count',(select count(*)::text from overback_private.ledger_journals),
 'subaccount_count',(select count(*)::text from overback_private.finance_subaccounts),
 'opening_posted',exists(select 1 from overback_private.ledger_journals where source_type='opening_balance' and reversal_of is null)
 );
end $fn$;
revoke all on function overback_private.opening_reconciliation_preview() from public,anon,authenticated;
grant execute on function overback_private.opening_reconciliation_preview() to authenticated;
create function public.overback_opening_preview()
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.opening_reconciliation_preview() $fn$;
revoke all on function public.overback_opening_preview() from public,anon,authenticated;
grant execute on function public.overback_opening_preview() to authenticated;

-- Minimal finance-only supplier chooser; do not grant accountants access to inventory internals.
create function overback_private.finance_supplier_options(p_search text default '')
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.payment_manager() then raise exception 'finance_access_denied' using errcode='42501';end if;
 if p_search is null or char_length(p_search)>100 then raise exception 'invalid_search' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.name_ar,q.id) from (
 select id,name_ar from public.inventory_suppliers where active and (btrim(p_search)='' or strpos(lower(name_ar),lower(btrim(p_search)))>0) order by name_ar,id limit 51
 )q),'[]'::jsonb);
end $fn$;
revoke all on function overback_private.finance_supplier_options(text) from public,anon,authenticated;
grant execute on function overback_private.finance_supplier_options(text) to authenticated;
create function public.overback_finance_supplier_options(p_search text default '')
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.finance_supplier_options(p_search) $fn$;
revoke all on function public.overback_finance_supplier_options(text) from public,anon,authenticated;
grant execute on function public.overback_finance_supplier_options(text) to authenticated;
