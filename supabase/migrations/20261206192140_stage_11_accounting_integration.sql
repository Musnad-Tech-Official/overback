-- Clean commercial boundary; fail without changing data if it is no longer clean.
select pg_advisory_xact_lock(994116);
select pg_advisory_xact_lock(994115);
lock table public.customer_orders,public.order_transfers,overback_private.checkout_holds,public.inventory_balances,public.inventory_lots in share row exclusive mode;
do $guard$ begin
 if exists(select 1 from public.customer_orders) or exists(select 1 from public.order_transfers) or exists(select 1 from overback_private.order_stock_issues) or exists(select 1 from overback_private.courier_collections) or exists(select 1 from overback_private.checkout_holds where released_at is null and converted_at is null and expires_at>statement_timestamp()) or exists(select 1 from overback_private.ledger_journals) then raise exception 'accounting_install_requires_clean_boundary';end if;
end $guard$;

-- Source: supabase/proposals/stage-11b1-finance-subaccounts.sql (blob 9620bc65d98c377aadb66cf0620c5b54d9630eee)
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



-- Source: supabase/proposals/stage-11b3-opening-approval.sql (blob 5d5c4fa2234ca99806af962512db8e0f710320cf)
-- Stage 11B3: immutable destination mapping and documented opening proposal.
-- Approval is not posting. No ledger or inventory writes from these RPCs.
create table overback_private.finance_destination_links(
 destination_id uuid primary key references public.payment_destinations(id) on delete restrict,
 subaccount_id uuid not null references overback_private.finance_subaccounts(id) on delete restrict,
 linked_by uuid not null,
 linked_at timestamptz not null default clock_timestamp()
);
alter table overback_private.finance_destination_links enable row level security;
revoke all on overback_private.finance_destination_links from public,anon,authenticated;
create trigger finance_destination_link_immutable before update or delete on overback_private.finance_destination_links for each row execute function overback_private.ledger_immutable();

create function overback_private.link_finance_destination(p_destination uuid,p_account uuid)
returns uuid language plpgsql security definer set search_path='' as $fn$
declare dest public.payment_destinations%rowtype; acct overback_private.finance_subaccounts%rowtype; prior uuid;
begin
 if not overback_private.payment_manager() then raise exception 'finance_access_denied' using errcode='42501';end if;
 if p_destination is null or p_account is null then raise exception 'invalid_mapping' using errcode='22023';end if;
 perform pg_advisory_xact_lock(994115);
 select subaccount_id into prior from overback_private.finance_destination_links where destination_id=p_destination;
 if found then
  if prior<>p_account then raise exception 'destination_already_linked' using errcode='22023';end if;
  return prior;
 end if;
 select * into dest from public.payment_destinations where id=p_destination for share;
 if not found then raise exception 'destination_unavailable' using errcode='22023';end if;
 select * into acct from overback_private.finance_subaccounts where id=p_account;
 if not found or acct.kind<>dest.kind or acct.currency_code<>dest.currency_code then raise exception 'destination_account_mismatch' using errcode='22023';end if;
 -- Regional destinations referring to the same physical account must share its subaccount.
 if exists(select 1 from overback_private.finance_destination_links l join public.payment_destinations d on d.id=l.destination_id
 where ((d.kind=dest.kind and lower(btrim(d.provider))=lower(btrim(dest.provider)) and lower(d.account_number)=lower(dest.account_number) and d.currency_code=dest.currency_code and l.subaccount_id<>p_account)
 or (l.subaccount_id=p_account and (d.kind<>dest.kind or lower(btrim(d.provider))<>lower(btrim(dest.provider)) or lower(d.account_number)<>lower(dest.account_number) or d.currency_code<>dest.currency_code)))) then raise exception 'physical_account_mismatch' using errcode='22023';end if;
 insert into overback_private.finance_destination_links(destination_id,subaccount_id,linked_by) values(p_destination,p_account,auth.uid());
 return p_account;
end $fn$;
-- Serialize link creation across regional aliases and subaccounts, not just destination ID.
-- A transaction-wide lock avoids conflicting links established concurrently.
revoke all on function overback_private.link_finance_destination(uuid,uuid) from public,anon,authenticated;
grant execute on function overback_private.link_finance_destination(uuid,uuid) to authenticated;
create function public.overback_link_finance_destination(p_destination uuid,p_account uuid)
returns uuid language sql security invoker set search_path='' as $fn$ select overback_private.link_finance_destination(p_destination,p_account) $fn$;
revoke all on function public.overback_link_finance_destination(uuid,uuid) from public,anon,authenticated;
grant execute on function public.overback_link_finance_destination(uuid,uuid) to authenticated;

-- Source inventory snapshot fingerprint includes each variant, quantity, value, and lot state.
-- Internal helper is not exposed; callers lock source tables before using it.
create function overback_private.opening_stock_snapshot()
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select jsonb_build_object('value_yer',(select coalesce(sum(stock_value_yer),0)::text from public.inventory_balances),
 'fingerprint',md5(jsonb_build_object('balances',coalesce((select jsonb_agg(jsonb_build_array(variant_id,quantity,stock_value_yer) order by variant_id) from public.inventory_balances),'[]'::jsonb),
 'lots',coalesce((select jsonb_agg(jsonb_build_array(id,variant_id,quantity,expires_on) order by id) from public.inventory_lots),'[]'::jsonb))::text))
$fn$;
revoke all on function overback_private.opening_stock_snapshot() from public,anon,authenticated;

create table overback_private.opening_proposals(
 id uuid primary key,
 business_date date not null,
 evidence_reference text not null check(char_length(btrim(evidence_reference)) between 3 and 500),
 inventory_snapshot jsonb not null,
 funding_equity_yer numeric(26,6) not null,
 subaccount_snapshot jsonb not null,
 prepared_by uuid not null,
 prepared_at timestamptz not null default clock_timestamp()
);
create table overback_private.opening_decisions(
 proposal_id uuid primary key references overback_private.opening_proposals(id) on delete restrict,
 decision text not null check(decision in ('approved','rejected')),
 note text not null check(char_length(btrim(note)) between 3 and 500),
 decided_by uuid not null,
 decided_at timestamptz not null default clock_timestamp()
);
-- Immutable revocation events preserve the original approval. One private active slot.
create table overback_private.opening_revocations(
 proposal_id uuid primary key references overback_private.opening_decisions(proposal_id) on delete restrict,
 note text not null check(char_length(btrim(note)) between 3 and 500),
 revoked_by uuid not null,
 revoked_at timestamptz not null default clock_timestamp()
);
alter table overback_private.opening_revocations enable row level security;
revoke all on overback_private.opening_revocations from public,anon,authenticated;
create trigger opening_revocation_immutable before update or delete on overback_private.opening_revocations for each row execute function overback_private.ledger_immutable();
create table overback_private.opening_approval_slot(
 singleton boolean primary key default true check(singleton),
 proposal_id uuid not null unique references overback_private.opening_decisions(proposal_id) on delete restrict
);
alter table overback_private.opening_approval_slot enable row level security;
revoke all on overback_private.opening_approval_slot from public,anon,authenticated;
alter table overback_private.opening_proposals enable row level security;
alter table overback_private.opening_decisions enable row level security;
revoke all on overback_private.opening_proposals,overback_private.opening_decisions from public,anon,authenticated;
create trigger opening_proposal_immutable before update or delete on overback_private.opening_proposals for each row execute function overback_private.ledger_immutable();
create trigger opening_decision_immutable before update or delete on overback_private.opening_decisions for each row execute function overback_private.ledger_immutable();

-- Each nonzero subaccount carries original amount and approved historical rate ID (foreign currencies).
-- Equity is an explicit input, never a computed balancing plug.
create function overback_private.prepare_opening(p_id uuid,p_evidence text,p_expected_stock text,p_equity text,p_accounts jsonb)
returns uuid language plpgsql security definer set search_path='' as $fn$
declare prior overback_private.opening_proposals%rowtype; snap jsonb; item jsonb; normalized jsonb:='[]'::jsonb;
 acct overback_private.finance_subaccounts%rowtype; aid uuid; rate uuid; fx numeric; amount numeric; yer numeric;
 equity numeric; assets numeric; liabilities numeric:=0; seen uuid[]:=array[]::uuid[];
begin
 if not overback_private.payment_manager() then raise exception 'finance_access_denied' using errcode='42501';end if;
 if p_id is null or p_evidence is null or char_length(btrim(p_evidence)) not between 3 and 500 or coalesce(p_expected_stock,'') !~ '^[0-9]{1,20}(\.[0-9]{1,6})?$' or coalesce(p_equity,'') !~ '^-?[0-9]{1,20}(\.[0-9]{1,6})?$' or jsonb_typeof(p_accounts) is distinct from 'array' or octet_length(p_accounts::text)>60000 then raise exception 'invalid_opening' using errcode='22023';end if;
 if jsonb_array_length(p_accounts)>150 then raise exception 'too_many_opening_accounts' using errcode='22023';end if;
 equity:=p_equity::numeric(26,6);
 perform pg_advisory_xact_lock(994116);
 -- Exclude writes including new inventory rows; keep this transaction short.
 lock table public.inventory_balances,public.inventory_lots in share mode;
 snap:=overback_private.opening_stock_snapshot();
 if (snap->>'value_yer')::numeric<>p_expected_stock::numeric then raise exception 'opening_inventory_changed' using errcode='40001';end if;
 assets:=(snap->>'value_yer')::numeric;
 for item in select value from jsonb_array_elements(p_accounts) order by value->>'subaccount_id' loop
  if jsonb_typeof(item) is distinct from 'object' or coalesce(item->>'amount','') !~ '^[0-9]{1,18}(\.[0-9]{1,2})?$' then raise exception 'invalid_opening_amount' using errcode='22023';end if;
  aid:=(item->>'subaccount_id')::uuid;rate:=nullif(item->>'rate_id','')::uuid;amount:=(item->>'amount')::numeric;
  if aid is null or aid=any(seen) or amount<=0 then raise exception 'invalid_opening_account' using errcode='22023';end if;
  seen:=array_append(seen,aid);
  select * into acct from overback_private.finance_subaccounts where id=aid;
  if not found then raise exception 'opening_account_missing' using errcode='22023';end if;
  if acct.currency_code='YER' then
   if rate is not null then raise exception 'unexpected_rate' using errcode='22023';end if;
   fx:=1;
  else
   select yer_per_unit into fx from overback_private.exchange_rate_history where id=rate and currency_code=acct.currency_code and effective_at<=statement_timestamp();
   if not found then raise exception 'opening_rate_missing' using errcode='22023';end if;
  end if;
  yer:=round(amount*fx,6);
  if yer<=0 or yer>=100000000000000000000::numeric then raise exception 'invalid_opening_yer' using errcode='22023';end if;
  if acct.kind='supplier' then liabilities:=liabilities+yer;else assets:=assets+yer;end if;
  normalized:=normalized||jsonb_build_array(jsonb_build_object('subaccount_id',aid,'label',acct.label,'control_code',acct.control_code,'currency_code',acct.currency_code,'amount',amount::text,'rate_id',rate,'yer_per_unit',fx::text,'amount_yer',yer::text));
 end loop;
 if assets<>liabilities+equity then raise exception 'opening_unbalanced' using errcode='22023';end if;
 select * into prior from overback_private.opening_proposals where id=p_id;
 if found then
  if prior.prepared_by<>auth.uid() or prior.evidence_reference<>btrim(p_evidence) or prior.inventory_snapshot<>snap or prior.funding_equity_yer<>equity or prior.subaccount_snapshot<>normalized then raise exception 'opening_request_conflict' using errcode='22023';end if;
  return p_id;
 end if;
 if exists(select 1 from overback_private.opening_approval_slot) or exists(select 1 from overback_private.ledger_journals where source_type='opening_balance') then raise exception 'opening_already_approved' using errcode='22023';end if;
 insert into overback_private.opening_proposals(id,business_date,evidence_reference,inventory_snapshot,funding_equity_yer,subaccount_snapshot,prepared_by)
 values(p_id,(now() at time zone 'Asia/Aden')::date,btrim(p_evidence),snap,equity,normalized,auth.uid());
 return p_id;
end $fn$;
revoke all on function overback_private.prepare_opening(uuid,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function overback_private.prepare_opening(uuid,text,text,text,jsonb) to authenticated;
create function public.overback_prepare_opening(p_id uuid,p_evidence text,p_expected_stock text,p_equity text,p_accounts jsonb)
returns uuid language sql security invoker set search_path='' as $fn$ select overback_private.prepare_opening(p_id,p_evidence,p_expected_stock,p_equity,p_accounts) $fn$;
revoke all on function public.overback_prepare_opening(uuid,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.overback_prepare_opening(uuid,text,text,text,jsonb) to authenticated;

create function overback_private.decide_opening(p_id uuid,p_decision text,p_note text)
returns text language plpgsql security definer set search_path='' as $fn$
declare proposal overback_private.opening_proposals%rowtype; prior overback_private.opening_decisions%rowtype;
begin
 if not overback_private.payment_manager() or not exists(select 1 from public.staff_memberships where user_id=auth.uid() and active and role='owner') then raise exception 'owner_required' using errcode='42501';end if;
 if p_id is null or p_decision is null or p_decision not in ('approved','rejected') or p_note is null or char_length(btrim(p_note)) not between 3 and 500 then raise exception 'invalid_opening_decision' using errcode='22023';end if;
 perform pg_advisory_xact_lock(994116);
 select * into proposal from overback_private.opening_proposals where id=p_id;
 if not found then raise exception 'opening_missing' using errcode='22023';end if;
 if proposal.prepared_by=auth.uid() then raise exception 'independent_approval_required' using errcode='42501';end if;
 select * into prior from overback_private.opening_decisions where proposal_id=p_id;
 if found then
  if exists(select 1 from overback_private.opening_revocations where proposal_id=p_id) then raise exception 'opening_approval_revoked' using errcode='22023';end if;
  if prior.decision<>p_decision or prior.note<>btrim(p_note) then raise exception 'opening_decision_conflict' using errcode='22023';end if;
  return prior.decision;
 end if;
 if p_decision='approved' then
  if exists(select 1 from overback_private.opening_approval_slot) then raise exception 'opening_already_approved' using errcode='22023';end if;
  lock table public.inventory_balances,public.inventory_lots in share mode;
  if proposal.inventory_snapshot is distinct from overback_private.opening_stock_snapshot() then raise exception 'opening_inventory_changed' using errcode='40001';end if;
  if exists(select 1 from overback_private.ledger_journals where source_type='opening_balance') then raise exception 'opening_already_posted' using errcode='22023';end if;
 end if;
 insert into overback_private.opening_decisions(proposal_id,decision,note,decided_by) values(p_id,p_decision,btrim(p_note),auth.uid());
 if p_decision='approved' then insert into overback_private.opening_approval_slot(proposal_id) values(p_id);end if;
 return p_decision;
end $fn$;
revoke all on function overback_private.decide_opening(uuid,text,text) from public,anon,authenticated;
grant execute on function overback_private.decide_opening(uuid,text,text) to authenticated;
create function public.overback_decide_opening(p_id uuid,p_decision text,p_note text)
returns text language sql security invoker set search_path='' as $fn$ select overback_private.decide_opening(p_id,p_decision,p_note) $fn$;
revoke all on function public.overback_decide_opening(uuid,text,text) from public,anon,authenticated;
grant execute on function public.overback_decide_opening(uuid,text,text) to authenticated;

create function overback_private.opening_proposal_page(p_page integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.payment_manager() then raise exception 'finance_access_denied' using errcode='42501';end if;
 if p_page is null or p_page<0 or p_page>10000 then raise exception 'invalid_page' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.prepared_at desc,q.id) from (
 select p.id,p.business_date,p.evidence_reference,p.inventory_snapshot,p.funding_equity_yer::text,p.subaccount_snapshot,p.prepared_at,case when r.proposal_id is not null then 'revoked' else coalesce(d.decision,'draft') end as status,d.note as decision_note,r.note as revocation_note,r.revoked_at
 from overback_private.opening_proposals p left join overback_private.opening_decisions d on d.proposal_id=p.id left join overback_private.opening_revocations r on r.proposal_id=p.id
 order by p.prepared_at desc,p.id limit 21 offset p_page*20
 )q),'[]'::jsonb);
end $fn$;
revoke all on function overback_private.opening_proposal_page(integer) from public,anon,authenticated;
grant execute on function overback_private.opening_proposal_page(integer) to authenticated;
create function public.overback_opening_proposals(p_page integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.opening_proposal_page(p_page) $fn$;
revoke all on function public.overback_opening_proposals(integer) from public,anon,authenticated;
grant execute on function public.overback_opening_proposals(integer) to authenticated;

-- Only owners can revoke an unposted approval. No journal is created or reversed.
create function overback_private.revoke_opening_approval(p_id uuid,p_note text)
returns text language plpgsql security definer set search_path='' as $fn$
declare prior overback_private.opening_revocations%rowtype;
begin
 if not overback_private.payment_manager() or not exists(select 1 from public.staff_memberships where user_id=auth.uid() and active and role='owner') then raise exception 'owner_required' using errcode='42501';end if;
 if p_id is null or p_note is null or char_length(btrim(p_note)) not between 3 and 500 then raise exception 'invalid_opening_revocation' using errcode='22023';end if;
 perform pg_advisory_xact_lock(994116);
 select * into prior from overback_private.opening_revocations where proposal_id=p_id;
 if found then
  if prior.note<>btrim(p_note) then raise exception 'opening_revocation_conflict' using errcode='22023';end if;
  return 'revoked';
 end if;
 if exists(select 1 from overback_private.ledger_journals where source_type='opening_balance') then raise exception 'opening_already_posted' using errcode='22023';end if;
 if not exists(select 1 from overback_private.opening_approval_slot s join overback_private.opening_decisions d on d.proposal_id=s.proposal_id where s.proposal_id=p_id and d.decision='approved') then raise exception 'opening_not_active' using errcode='22023';end if;
 insert into overback_private.opening_revocations(proposal_id,note,revoked_by) values(p_id,btrim(p_note),auth.uid());
 delete from overback_private.opening_approval_slot where proposal_id=p_id;
 return 'revoked';
end $fn$;
revoke all on function overback_private.revoke_opening_approval(uuid,text) from public,anon,authenticated;
grant execute on function overback_private.revoke_opening_approval(uuid,text) to authenticated;
create function public.overback_revoke_opening_approval(p_id uuid,p_note text)
returns text language sql security invoker set search_path='' as $fn$ select overback_private.revoke_opening_approval(p_id,p_note) $fn$;
revoke all on function public.overback_revoke_opening_approval(uuid,text) from public,anon,authenticated;
grant execute on function public.overback_revoke_opening_approval(uuid,text) to authenticated;



-- Source: supabase/proposals/stage-11b6-opening-posting.sql (blob 3f0ace4aed5896e62f16bf25249ad3b1ca49bda3)
-- Candidate only: no client posting RPC, no migration-side postings.
create table overback_private.opening_postings(
 proposal_id uuid primary key references overback_private.opening_proposals(id) on delete restrict,
 journal_id uuid not null unique references overback_private.ledger_journals(id) on delete restrict,
 note text not null check(char_length(btrim(note)) between 3 and 500),
 posted_by uuid not null, posted_at timestamptz not null default clock_timestamp()
);
create table overback_private.finance_subledger_lines(
 journal_id uuid not null, line_no integer not null,
 subaccount_id uuid not null references overback_private.finance_subaccounts(id) on delete restrict,
 currency_code text not null references public.currencies(code) on delete restrict,
 original_amount numeric(26,2) not null check(original_amount>0),
 rate_id uuid references overback_private.exchange_rate_history(id) on delete restrict,
 yer_per_unit numeric(24,8) not null check(yer_per_unit>0),
 amount_yer numeric(26,6) not null check(amount_yer>0),
 primary key(journal_id,line_no),
 foreign key(journal_id,line_no) references overback_private.ledger_lines(journal_id,line_no) on delete restrict,
 check(round(original_amount*yer_per_unit,6)=amount_yer),
 check((currency_code='YER' and rate_id is null and yer_per_unit=1) or (currency_code<>'YER' and rate_id is not null))
);
create index finance_subledger_account on overback_private.finance_subledger_lines(subaccount_id,journal_id);
alter table overback_private.opening_postings enable row level security;
alter table overback_private.finance_subledger_lines enable row level security;
revoke all on overback_private.opening_postings,overback_private.finance_subledger_lines from public,anon,authenticated;
create trigger opening_posting_immutable before update or delete on overback_private.opening_postings for each row execute function overback_private.ledger_immutable();
create trigger finance_subledger_immutable before update or delete on overback_private.finance_subledger_lines for each row execute function overback_private.ledger_immutable();
create function overback_private.assert_finance_subledger_line() returns trigger language plpgsql set search_path='' as $fn$
begin
 if not exists(select 1 from overback_private.finance_subaccounts a join overback_private.ledger_lines l on l.journal_id=new.journal_id and l.line_no=new.line_no where a.id=new.subaccount_id and a.currency_code=new.currency_code and a.control_code=l.account_code and l.debit_yer+l.credit_yer=new.amount_yer) then raise exception 'subledger_control_mismatch' using errcode='23514';end if;
 if new.rate_id is not null and not exists(select 1 from overback_private.exchange_rate_history h where h.id=new.rate_id and h.currency_code=new.currency_code and h.yer_per_unit=new.yer_per_unit) then raise exception 'subledger_rate_mismatch' using errcode='23514';end if;
 return new;
end $fn$;
revoke all on function overback_private.assert_finance_subledger_line() from public,anon,authenticated;
create trigger finance_subledger_validate before insert on overback_private.finance_subledger_lines for each row execute function overback_private.assert_finance_subledger_line();
create function overback_private.assert_opening_subledger() returns trigger language plpgsql set search_path='' as $fn$
begin
 if not exists(select 1 from overback_private.ledger_journals j where j.id=new.journal_id and j.source_type='opening_balance' and j.source_id=new.proposal_id and j.reversal_of is null) or exists(select 1 from overback_private.ledger_lines l where l.journal_id=new.journal_id and l.account_code in ('1100','1110','2100') and not exists(select 1 from overback_private.finance_subledger_lines s where s.journal_id=l.journal_id and s.line_no=l.line_no)) then raise exception 'opening_subledger_incomplete' using errcode='23514';end if;
 return null;
end $fn$;
revoke all on function overback_private.assert_opening_subledger() from public,anon,authenticated;
create constraint trigger opening_subledger_complete after insert on overback_private.opening_postings deferrable initially deferred for each row execute function overback_private.assert_opening_subledger();
create function overback_private.post_approved_opening(p_id uuid,p_note text) returns uuid language plpgsql security invoker set search_path='' as $fn$
declare p overback_private.opening_proposals%rowtype; prior overback_private.opening_postings%rowtype; lines jsonb:='[]'::jsonb; item jsonb; stock numeric; equity numeric; amount numeric; code text; jid uuid; n integer:=0; idx integer; actor uuid:=auth.uid();
begin
 if not overback_private.payment_manager() or not exists(select 1 from public.staff_memberships where user_id=actor and active and role='owner') then raise exception 'owner_required' using errcode='42501';end if;
 if p_id is null or p_note is null or char_length(btrim(p_note)) not between 3 and 500 then raise exception 'invalid_opening_posting' using errcode='22023';end if;
 perform pg_advisory_xact_lock(994116);
 select * into prior from overback_private.opening_postings where proposal_id=p_id;
 if found then
  if prior.note<>btrim(p_note) then raise exception 'opening_posting_conflict' using errcode='22023';end if;
  return prior.journal_id;
 end if;
 if exists(select 1 from overback_private.ledger_journals where source_type='opening_balance') then raise exception 'opening_already_posted' using errcode='22023';end if;
 select * into p from overback_private.opening_proposals where id=p_id;
 if not found or not exists(select 1 from overback_private.opening_approval_slot s join overback_private.opening_decisions d on d.proposal_id=s.proposal_id where s.proposal_id=p_id and d.decision='approved') or exists(select 1 from overback_private.opening_revocations where proposal_id=p_id) then raise exception 'opening_not_approved' using errcode='22023';end if;
 lock table public.inventory_balances,public.inventory_lots in share mode;
 if p.inventory_snapshot is distinct from overback_private.opening_stock_snapshot() then raise exception 'opening_inventory_changed' using errcode='40001';end if;
 -- Fully reversed historical pairs have no net effect. Any other prior journal blocks opening.
 if exists(select 1 from overback_private.ledger_journals j where j.reversal_of is null and not exists(select 1 from overback_private.ledger_journals r where r.reversal_of=j.id)) then raise exception 'opening_existing_ledger_activity' using errcode='22023';end if;
 stock:=(p.inventory_snapshot->>'value_yer')::numeric;equity:=p.funding_equity_yer;
 if stock>0 then lines:=lines||jsonb_build_array(jsonb_build_object('account','1200','debit',stock::text,'credit','0'));n:=1;end if;
 for item in select value from jsonb_array_elements(p.subaccount_snapshot) loop
  code:=item->>'control_code';amount:=(item->>'amount_yer')::numeric;
  if code not in ('1100','1110','2100') or amount<=0 then raise exception 'invalid_approved_snapshot' using errcode='22023';end if;
  lines:=lines||jsonb_build_array(jsonb_build_object('account',code,'debit',case when code='2100' then '0' else amount::text end,'credit',case when code='2100' then amount::text else '0' end));
 end loop;
 if equity<>0 then lines:=lines||jsonb_build_array(jsonb_build_object('account','3100','debit',greatest(-equity,0)::text,'credit',greatest(equity,0)::text));end if;
 -- Zero-value opening is intentionally unsupported pending cutover design.
 jid:=overback_private.post_journal('opening_balance',p_id,'تسوية افتتاحية معتمدة',actor,lines);
 idx:=n;
 for item in select value from jsonb_array_elements(p.subaccount_snapshot) loop
  idx:=idx+1;
  insert into overback_private.finance_subledger_lines(journal_id,line_no,subaccount_id,currency_code,original_amount,rate_id,yer_per_unit,amount_yer) values(jid,idx,(item->>'subaccount_id')::uuid,item->>'currency_code',(item->>'amount')::numeric,(item->>'rate_id')::uuid,(item->>'yer_per_unit')::numeric,(item->>'amount_yer')::numeric);
 end loop;
 insert into overback_private.opening_postings(proposal_id,journal_id,note,posted_by) values(p_id,jid,btrim(p_note),actor);
 return jid;
end $fn$;
revoke all on function overback_private.post_approved_opening(uuid,text) from public,anon,authenticated;

create or replace function overback_private.opening_proposal_page(p_page integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.payment_manager() then raise exception 'finance_access_denied' using errcode='42501';end if;
 if p_page is null or p_page<0 or p_page>10000 then raise exception 'invalid_page' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.prepared_at desc,q.id) from (
 select p.id,p.business_date,p.evidence_reference,p.inventory_snapshot,p.funding_equity_yer::text,p.subaccount_snapshot,p.prepared_at,case when op.proposal_id is not null then 'posted' when r.proposal_id is not null then 'revoked' else coalesce(d.decision,'draft') end as status,d.note as decision_note,r.note as revocation_note,r.revoked_at,op.journal_id,op.posted_at
 from overback_private.opening_proposals p left join overback_private.opening_decisions d on d.proposal_id=p.id left join overback_private.opening_revocations r on r.proposal_id=p.id left join overback_private.opening_postings op on op.proposal_id=p.id
 order by p.prepared_at desc,p.id limit 21 offset p_page*20
 )q),'[]'::jsonb);
end $fn$;
-- Finance-only historical rate chooser, without exposing the history table.
create function overback_private.opening_rate_options(p_currency text)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.payment_manager() then raise exception 'finance_access_denied' using errcode='42501';end if;
 if p_currency is null or p_currency not in ('SAR','USD') then raise exception 'invalid_currency' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.effective_at desc,q.id) from (
 select h.id,h.currency_code,r.name_ar as region_name,h.yer_per_unit::text,h.effective_at
 from overback_private.exchange_rate_history h join public.pricing_regions r on r.id=h.region_id
 where h.currency_code=p_currency and h.effective_at<=statement_timestamp() order by h.effective_at desc,h.id limit 101
 )q),'[]'::jsonb);
end $fn$;
revoke all on function overback_private.opening_rate_options(text) from public,anon,authenticated;
grant execute on function overback_private.opening_rate_options(text) to authenticated;
create function public.overback_opening_rate_options(p_currency text)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.opening_rate_options(p_currency) $fn$;
revoke all on function public.overback_opening_rate_options(text) from public,anon,authenticated;
grant execute on function public.overback_opening_rate_options(text) to authenticated;



-- Source: supabase/proposals/stage-11b9-account-lifecycle.sql (blob bb5cb38f1ba843a75a9f088d0439f7eba4899589)
-- Stage 11B9 candidate: immutable account lifecycle. No client mutation grant.
create table overback_private.finance_account_events(
 request_id uuid primary key,
 subaccount_id uuid not null references overback_private.finance_subaccounts(id) on delete restrict,
 state text not null check(state in ('active','closed')),
 note text not null check(char_length(btrim(note)) between 3 and 500),
 actor_id uuid not null,
 created_at timestamptz not null default clock_timestamp(),
 unique(subaccount_id,state)
);
alter table overback_private.finance_account_events enable row level security;
revoke all on overback_private.finance_account_events from public,anon,authenticated;
create trigger finance_account_event_immutable before update or delete on overback_private.finance_account_events for each row execute function overback_private.ledger_immutable();
create function overback_private.finance_account_state(p_account uuid)
returns text language sql stable security invoker set search_path='' as $fn$
 select case when exists(select 1 from overback_private.finance_account_events where subaccount_id=p_account and state='closed') then 'closed'
 when exists(select 1 from overback_private.finance_account_events where subaccount_id=p_account and state='active') then 'active' else 'pending' end
$fn$;
revoke all on function overback_private.finance_account_state(uuid) from public,anon,authenticated;

-- Signed exact original-currency and base-currency balances derive from the linked journal line.
create function overback_private.finance_account_balance(p_account uuid)
returns table(original_balance numeric,balance_yer numeric) language sql stable security invoker set search_path='' as $fn$
 select coalesce(sum(case when l.debit_yer>0 then s.original_amount else -s.original_amount end),0),
 coalesce(sum(l.debit_yer-l.credit_yer),0)
 from overback_private.finance_subledger_lines s join overback_private.ledger_lines l using(journal_id,line_no) where s.subaccount_id=p_account
$fn$;
revoke all on function overback_private.finance_account_balance(uuid) from public,anon,authenticated;

-- All lifecycle/financial writers acquire 994116 before any destination mapping lock 994115.
-- Terminal closure; correction of a closed identity requires a new documented workflow.
create function overback_private.change_finance_account_state(p_request uuid,p_account uuid,p_state text,p_note text)
returns text language plpgsql security invoker set search_path='' as $fn$
declare a overback_private.finance_subaccounts%rowtype; prior overback_private.finance_account_events%rowtype;
 old_state text; original_balance numeric; balance_yer numeric; actor uuid:=auth.uid();
begin
 if not overback_private.payment_manager() or not exists(select 1 from public.staff_memberships where user_id=actor and active and role='owner') then raise exception 'owner_required' using errcode='42501';end if;
 if p_request is null or p_account is null or p_state is null or p_state not in ('active','closed') or p_note is null or char_length(btrim(p_note)) not between 3 and 500 then raise exception 'invalid_account_transition' using errcode='22023';end if;
 perform pg_advisory_xact_lock(994116);
 perform pg_advisory_xact_lock(994115);
 select * into prior from overback_private.finance_account_events where request_id=p_request;
 if found then
  if prior.subaccount_id<>p_account or prior.state<>p_state or prior.note<>btrim(p_note) or prior.actor_id<>actor then raise exception 'account_transition_conflict' using errcode='22023';end if;
  return prior.state;
 end if;
 select * into a from overback_private.finance_subaccounts where id=p_account;
 if not found then raise exception 'finance_account_missing' using errcode='22023';end if;
 old_state:=overback_private.finance_account_state(p_account);
 if old_state='closed' or old_state=p_state then raise exception 'account_transition_invalid' using errcode='22023';end if;
 if p_state='active' then
  if not exists(select 1 from overback_private.opening_postings) then raise exception 'opening_not_posted' using errcode='22023';end if;
  if not exists(select 1 from public.currencies where code=a.currency_code and enabled) then raise exception 'currency_unavailable' using errcode='22023';end if;
  if a.supplier_id is not null and not exists(select 1 from public.inventory_suppliers where id=a.supplier_id and active) then raise exception 'supplier_unavailable' using errcode='22023';end if;
 else
  select b.original_balance,b.balance_yer into original_balance,balance_yer from overback_private.finance_account_balance(p_account) b;
  if original_balance<>0 or balance_yer<>0 then raise exception 'account_balance_not_zero' using errcode='22023';end if;
  if exists(select 1 from overback_private.finance_destination_links l join public.payment_destinations d on d.id=l.destination_id where l.subaccount_id=p_account and d.active) then raise exception 'account_has_active_destination' using errcode='22023';end if;
  if exists(select 1 from overback_private.opening_approval_slot s join overback_private.opening_proposals p on p.id=s.proposal_id cross join lateral jsonb_array_elements(p.subaccount_snapshot) as t(v) where v->>'subaccount_id'=p_account::text and not exists(select 1 from overback_private.opening_postings op where op.proposal_id=p.id)) then raise exception 'account_has_approved_opening' using errcode='22023';end if;
 end if;
 insert into overback_private.finance_account_events(request_id,subaccount_id,state,note,actor_id) values(p_request,p_account,p_state,btrim(p_note),actor);
 return p_state;
end $fn$;
revoke all on function overback_private.change_finance_account_state(uuid,uuid,text,text) from public,anon,authenticated;

-- No closed identities may enter a new opening or be posted from a stale draft.
create function overback_private.guard_opening_account_state()
returns trigger language plpgsql security invoker set search_path='' as $fn$
declare snapshot jsonb;
begin
 perform pg_advisory_xact_lock(994116);
 if tg_table_name='opening_proposals' then snapshot:=new.subaccount_snapshot;
 else select subaccount_snapshot into snapshot from overback_private.opening_proposals where id=new.proposal_id;end if;
 if exists(select 1 from jsonb_array_elements(snapshot) as t(v) where overback_private.finance_account_state((v->>'subaccount_id')::uuid)='closed') then raise exception 'opening_closed_account' using errcode='22023';end if;
 return new;
end $fn$;
revoke all on function overback_private.guard_opening_account_state() from public,anon,authenticated;
create trigger opening_proposal_account_guard before insert on overback_private.opening_proposals for each row execute function overback_private.guard_opening_account_state();
create trigger opening_posting_account_guard before insert on overback_private.opening_postings for each row execute function overback_private.guard_opening_account_state();

-- The approved opening may establish a pending account's balance. Later events require active state.
create function overback_private.guard_subledger_account_state()
returns trigger language plpgsql security invoker set search_path='' as $fn$
declare state text; source text;
begin
 perform pg_advisory_xact_lock(994116);
 state:=overback_private.finance_account_state(new.subaccount_id);
 select source_type into source from overback_private.ledger_journals where id=new.journal_id;
 if state='closed' or (source is distinct from 'opening_balance' and state<>'active') then raise exception 'finance_account_not_usable' using errcode='22023';end if;
 return new;
end $fn$;
revoke all on function overback_private.guard_subledger_account_state() from public,anon,authenticated;
create trigger finance_subledger_state_guard before insert on overback_private.finance_subledger_lines for each row execute function overback_private.guard_subledger_account_state();

-- Serialize destination edits with link creation and account closure before row locks are acquired.
create function overback_private.lock_finance_destination_edit()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin perform pg_advisory_xact_lock(994115);return null;end $fn$;
revoke all on function overback_private.lock_finance_destination_edit() from public,anon,authenticated;
create trigger finance_destination_edit_lock before insert or update on public.payment_destinations for each statement execute function overback_private.lock_finance_destination_edit();
create function overback_private.guard_destination_account_state()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if tg_table_name='finance_destination_links' then
  if overback_private.finance_account_state(new.subaccount_id)='closed' then raise exception 'destination_account_closed' using errcode='22023';end if;
 elsif new.active and exists(select 1 from overback_private.finance_destination_links l where l.destination_id=new.id and overback_private.finance_account_state(l.subaccount_id)='closed') then raise exception 'destination_account_closed' using errcode='22023';end if;
 return new;
end $fn$;
revoke all on function overback_private.guard_destination_account_state() from public,anon,authenticated;
create trigger finance_link_state_guard before insert on overback_private.finance_destination_links for each row execute function overback_private.guard_destination_account_state();
create trigger finance_destination_state_guard before insert or update on public.payment_destinations for each row execute function overback_private.guard_destination_account_state();

-- Finance-only read model; no raw table grants and no mutation endpoint.
create function overback_private.finance_account_lifecycle(p_account uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare a overback_private.finance_subaccounts%rowtype; result jsonb;
begin
 if not overback_private.payment_manager() then raise exception 'finance_access_denied' using errcode='42501';end if;
 select * into a from overback_private.finance_subaccounts where id=p_account;
 if not found then raise exception 'finance_account_missing' using errcode='22023';end if;
 select jsonb_build_object('id',a.id,'currency_code',a.currency_code,'state',overback_private.finance_account_state(a.id),'original_balance',b.original_balance::text,'balance_yer',b.balance_yer::text,'opening_posted',exists(select 1 from overback_private.opening_postings)) into result from overback_private.finance_account_balance(a.id) b;
 return result;
end $fn$;
revoke all on function overback_private.finance_account_lifecycle(uuid) from public,anon,authenticated;
grant execute on function overback_private.finance_account_lifecycle(uuid) to authenticated;
create function public.overback_finance_account_lifecycle(p_account uuid)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.finance_account_lifecycle(p_account) $fn$;
revoke all on function public.overback_finance_account_lifecycle(uuid) from public,anon,authenticated;
grant execute on function public.overback_finance_account_lifecycle(uuid) to authenticated;

-- Bounded finance list with balances calculated within the same statement snapshot.
create function overback_private.finance_account_details(p_page integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.payment_manager() then raise exception 'finance_access_denied' using errcode='42501';end if;
 if p_page is null or p_page<0 or p_page>10000 then raise exception 'invalid_page' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.kind,q.label,q.id) from (
 select a.id,a.kind,a.label,a.identity_key,a.currency_code,a.supplier_id,a.control_code,a.created_at,
 overback_private.finance_account_state(a.id) as state,b.original_balance::text,b.balance_yer::text,
 exists(select 1 from overback_private.opening_postings) as opening_posted
 from (select * from overback_private.finance_subaccounts order by kind,label,id limit 51 offset p_page*50) a
 cross join lateral overback_private.finance_account_balance(a.id) b
 )q),'[]'::jsonb);
end $fn$;
revoke all on function overback_private.finance_account_details(integer) from public,anon,authenticated;
grant execute on function overback_private.finance_account_details(integer) to authenticated;
create function public.overback_finance_account_details(p_page integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.finance_account_details(p_page) $fn$;
revoke all on function public.overback_finance_account_details(integer) from public,anon,authenticated;
grant execute on function public.overback_finance_account_details(integer) to authenticated;

create function overback_private.finance_destination_link_page(p_page integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.payment_manager() then raise exception 'finance_access_denied' using errcode='42501';end if;
 if p_page is null or p_page<0 or p_page>10000 then raise exception 'invalid_page' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.provider,q.id) from (
 select d.id,d.kind,d.provider,right(d.account_number,4) as account_suffix,d.currency_code,r.name_ar as region_name,d.active,
 l.subaccount_id,a.label as account_label,case when a.id is null then null else overback_private.finance_account_state(a.id) end as account_state
 from public.payment_destinations d left join public.pricing_regions r on r.id=d.region_id
 left join overback_private.finance_destination_links l on l.destination_id=d.id left join overback_private.finance_subaccounts a on a.id=l.subaccount_id
 order by d.provider,d.id limit 51 offset p_page*50
 )q),'[]'::jsonb);
end $fn$;
revoke all on function overback_private.finance_destination_link_page(integer) from public,anon,authenticated;
grant execute on function overback_private.finance_destination_link_page(integer) to authenticated;
create function public.overback_finance_destination_links(p_page integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.finance_destination_link_page(p_page) $fn$;
revoke all on function public.overback_finance_destination_links(integer) from public,anon,authenticated;
grant execute on function public.overback_finance_destination_links(integer) to authenticated;



-- Source: supabase/proposals/stage-11c1-inventory-accounting.sql (blob a17436fe669e41db5aa4bc21870fcc23879a4c91)
-- Stage 11C1: inventory-event accounting candidate. No live cutover.
-- The gate remains empty until all operational posting paths are ready. No public activation.
create table overback_private.accounting_cutover(
 singleton boolean primary key default true check(singleton),
 opening_proposal_id uuid not null unique references overback_private.opening_postings(proposal_id) on delete restrict,
 enabled_by uuid not null,
 enabled_at timestamptz not null default clock_timestamp()
);
alter table overback_private.accounting_cutover enable row level security;
revoke all on overback_private.accounting_cutover from public,anon,authenticated;
create trigger accounting_cutover_immutable before update or delete on overback_private.accounting_cutover for each row execute function overback_private.ledger_immutable();

-- YER inventory cost is exact to six decimals; foreign original amounts remain two decimals.
alter table overback_private.finance_subledger_lines alter column original_amount type numeric(26,6);
alter table overback_private.finance_subledger_lines add constraint finance_foreign_original_precision check(currency_code='YER' or original_amount=round(original_amount,2));

-- All inventory requests serialize with opening/cutover before inventory row locks.
create function overback_private.lock_inventory_accounting()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin perform pg_advisory_xact_lock(994116);return null;end $fn$;
revoke all on function overback_private.lock_inventory_accounting() from public,anon,authenticated;
create trigger inventory_accounting_lock before insert on overback_private.inventory_requests for each statement execute function overback_private.lock_inventory_accounting();

-- The completed authoritative inventory request, not client amounts, is the posting source.
-- Receipt currently records cost without payment proof: recognize supplier payable, not cash.
create function overback_private.post_inventory_accounting()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare receipt public.purchase_receipts%rowtype; aid uuid; jid uuid; value_yer numeric; movement_count bigint; amount_text text; debit_code text; credit_code text;
begin
 if old.result is not null or new.result is null then return new;end if;
 if not exists(select 1 from overback_private.accounting_cutover) then return new;end if;
 if new.operation='receive' then
  select * into receipt from public.purchase_receipts where request_id=new.request_id;
  if not found or receipt.received_by<>new.actor_id or receipt.id::text is distinct from new.result->>'receipt_id' then raise exception 'receipt_accounting_source_mismatch' using errcode='23514';end if;
  select count(*),coalesce(sum(value_delta_yer),0) into movement_count,value_yer from public.inventory_movements where request_id=new.request_id and receipt_id=receipt.id and kind='receipt';
  if movement_count=0 or value_yer<>receipt.total_yer then raise exception 'receipt_accounting_value_mismatch' using errcode='23514';end if;
  select id into aid from overback_private.finance_subaccounts where supplier_id=receipt.supplier_id and kind='supplier' and currency_code='YER';
  if aid is null or overback_private.finance_account_state(aid)<>'active' then raise exception 'supplier_finance_account_required' using errcode='22023';end if;
  amount_text:=value_yer::text;
  jid:=overback_private.post_journal('inventory_receipt',receipt.id,'استلام مشتريات على حساب المورد',new.actor_id,jsonb_build_array(
   jsonb_build_object('account','1200','debit',amount_text,'credit','0'),
   jsonb_build_object('account','2100','debit','0','credit',amount_text)));
  insert into overback_private.finance_subledger_lines(journal_id,line_no,subaccount_id,currency_code,original_amount,rate_id,yer_per_unit,amount_yer)
  values(jid,2,aid,'YER',value_yer,null,1,value_yer);
 elsif new.operation in ('stocktake','damage') then
  select count(*),coalesce(sum(value_delta_yer),0) into movement_count,value_yer from public.inventory_movements where request_id=new.request_id and kind=new.operation;
  if new.result->>'changed'='false' then
   if movement_count<>0 then raise exception 'adjustment_source_mismatch' using errcode='23514';end if;
   return new;
  end if;
  if new.result->>'changed' is distinct from 'true' or movement_count<>1 then raise exception 'adjustment_source_mismatch' using errcode='23514';end if;
  if value_yer=0 then return new;end if;
  amount_text:=abs(value_yer)::text;
  debit_code:=case when value_yer>0 then '1200' else '5200' end;
  credit_code:=case when value_yer>0 then '5200' else '1200' end;
  perform overback_private.post_journal('inventory_adjustment',new.request_id,'فرق جرد أو تالف المخزون',new.actor_id,jsonb_build_array(
   jsonb_build_object('account',debit_code,'debit',amount_text,'credit','0'),
   jsonb_build_object('account',credit_code,'debit','0','credit',amount_text)));
 else raise exception 'unsupported_inventory_accounting_event' using errcode='22023';
 end if;
 return new;
end $fn$;
revoke all on function overback_private.post_inventory_accounting() from public,anon,authenticated;
create trigger inventory_accounting_on_complete after update of result on overback_private.inventory_requests for each row execute function overback_private.post_inventory_accounting();

-- Receipt journal cannot commit without its exact supplier control line.
create function overback_private.assert_receipt_accounting()
returns trigger language plpgsql set search_path='' as $fn$
begin
 if new.source_type='inventory_receipt' and not exists(
 select 1 from public.purchase_receipts r join overback_private.ledger_lines l on l.journal_id=new.id and l.line_no=2
 join overback_private.finance_subledger_lines s using(journal_id,line_no)
 join overback_private.finance_subaccounts a on a.id=s.subaccount_id
 where r.id=new.source_id and r.total_yer=l.credit_yer and l.account_code='2100' and a.supplier_id=r.supplier_id and a.currency_code='YER' and s.amount_yer=r.total_yer)
 then raise exception 'receipt_subledger_incomplete' using errcode='23514';end if;
 return null;
end $fn$;
revoke all on function overback_private.assert_receipt_accounting() from public,anon,authenticated;
create constraint trigger receipt_accounting_complete after insert on overback_private.ledger_journals deferrable initially deferred for each row execute function overback_private.assert_receipt_accounting();



-- Source: supabase/proposals/stage-11c2-transfer-accounting.sql (blob 618315db65a50d66723af89e30c77b25d4b9d4e9)
-- Stage 11C2: verified transfer accounting candidate; no live activation.
-- Receipts are evidence, not cash. Recognize confirmed funds as customer advances.
-- Foreign amounts use the immutable checkout rate, not today's rate or the catalog base total.
create or replace function overback_private.review_transfer(p_order uuid,p_action text,p_reference text,p_amount text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare t public.order_transfers%rowtype;o public.customer_orders%rowtype;ref text:=upper(btrim(p_reference));note text:=btrim(p_note);amount numeric;
begin
 if not overback_private.payment_manager() then raise exception 'payment_access_denied' using errcode='42501';end if;
 if p_action is null or p_action not in ('verify','reject') or note is null or char_length(note) not between 3 and 500 then raise exception 'invalid_review' using errcode='22023';end if;
 -- Common accounting lock before any order, transfer or destination row locks.
 perform pg_advisory_xact_lock(994116);
 select * into o from public.customer_orders where id=p_order and payment_method='manual_transfer' for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 select * into strict t from public.order_transfers where order_id=o.id for update;
 if p_action='verify' then
  if ref is null or ref !~ '^[A-Z0-9][A-Z0-9._/-]{0,119}$' or p_amount is null or p_amount !~ '^[0-9]{1,24}(\.[0-9]{1,2})?$' then raise exception 'invalid_payment_record' using errcode='22023';end if;
  amount:=p_amount::numeric;
  if t.status='verified' and t.verified_reference=ref and t.verified_amount=amount then return 'verified';end if;
  if o.status<>'pending_confirmation' or t.status<>'submitted' or amount<>t.expected_amount or o.currency_code<>t.currency_code then raise exception 'payment_mismatch' using errcode='22023';end if;
  update public.order_transfers set status='verified',verified_reference=ref,verified_amount=amount,reviewed_by=auth.uid(),reviewed_at=clock_timestamp(),review_note=note where order_id=o.id;
  -- Actual order confirmation remains a separate authorized sales operation.
  return 'verified';
 else
  if t.status='rejected' then return 'rejected';end if;
  if o.status<>'pending_confirmation' or t.status not in ('awaiting_proof','submitted') then raise exception 'invalid_transfer_state' using errcode='22023';end if;
  -- Do not reject a not-yet-submitted receipt during its upload window.
  if t.status='awaiting_proof' and (t.proof_due_at>clock_timestamp() or exists(select 1 from storage.objects s where s.bucket_id='payment-receipts' and s.name=o.id::text||'/receipt')) then raise exception 'proof_window_open' using errcode='22023';end if;
  update public.order_transfers set status='rejected',reviewed_by=auth.uid(),reviewed_at=clock_timestamp(),review_note=note where order_id=o.id;
  update public.customer_orders set status='cancelled',updated_at=clock_timestamp() where id=o.id;
  update overback_private.checkout_holds set released_at=coalesce(released_at,clock_timestamp()) where id=o.hold_id;
  insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(o.id,auth.uid(),o.status,'cancelled','transfer_rejected_no_funds');
  return 'rejected';
 end if;
end $fn$;

create function overback_private.post_verified_transfer_accounting()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype; a overback_private.finance_subaccounts%rowtype;
 rate numeric; rid uuid; amount_yer numeric; jid uuid;
begin
 if old.status='verified' then
  if new is distinct from old then raise exception 'verified_transfer_immutable' using errcode='55000';end if;
  return new;
 end if;
 if new.status<>'verified' or not exists(select 1 from overback_private.accounting_cutover) then return new;end if;
 if old.status<>'submitted' or new.reviewed_by is distinct from auth.uid() or not overback_private.payment_manager() then raise exception 'transfer_accounting_source_mismatch' using errcode='23514';end if;
 perform pg_advisory_xact_lock(994115);
 select * into strict o from public.customer_orders where id=new.order_id;
 if o.payment_method<>'manual_transfer' or o.status<>'pending_confirmation'
 or new.currency_code is distinct from o.currency_code or new.verified_amount is distinct from o.total_display
 or new.destination_snapshot->>'currency_code' is distinct from new.currency_code then raise exception 'transfer_accounting_source_mismatch' using errcode='23514';end if;
 select s.* into a from overback_private.finance_destination_links l
 join overback_private.finance_subaccounts s on s.id=l.subaccount_id
 join public.payment_destinations d on d.id=l.destination_id
 where l.destination_id=new.destination_id and s.currency_code=new.currency_code and s.kind=d.kind
 and s.control_code='1110' and d.currency_code=new.currency_code
 and d.kind=new.destination_snapshot->>'kind'
 and lower(btrim(d.provider))=lower(btrim(new.destination_snapshot->>'provider'))
 and lower(d.account_number)=lower(new.destination_snapshot->>'account_number');
 if not found or overback_private.finance_account_state(a.id)<>'active' then raise exception 'transfer_finance_account_required' using errcode='22023';end if;
 rate:=(o.quote->>'yer_per_unit')::numeric;rid:=(o.quote->>'rate_id')::uuid;
 if o.quote->>'currency' is distinct from new.currency_code or rate is null or rate<=0
 or (new.currency_code='YER' and (rate<>1 or rid is not null))
 or (new.currency_code<>'YER' and not exists(select 1 from overback_private.exchange_rate_history h where h.id=rid and h.region_id=o.region_id and h.currency_code=new.currency_code and h.yer_per_unit=rate))
 then raise exception 'transfer_accounting_rate_mismatch' using errcode='23514';end if;
 amount_yer:=round(new.verified_amount*rate,6);
 if amount_yer<=0 then raise exception 'transfer_accounting_zero_value' using errcode='22023';end if;
 jid:=overback_private.post_journal('verified_transfer',new.order_id,'حوالة مستلمة مقدماً من العميل',new.reviewed_by,jsonb_build_array(
 jsonb_build_object('account','1110','debit',amount_yer::text,'credit','0'),
 jsonb_build_object('account','2200','debit','0','credit',amount_yer::text)));
 insert into overback_private.finance_subledger_lines(journal_id,line_no,subaccount_id,currency_code,original_amount,rate_id,yer_per_unit,amount_yer)
 values(jid,1,a.id,new.currency_code,new.verified_amount,rid,rate,amount_yer);
 return new;
end $fn$;
revoke all on function overback_private.post_verified_transfer_accounting() from public,anon,authenticated;
create trigger verified_transfer_accounting after update on public.order_transfers for each row execute function overback_private.post_verified_transfer_accounting();

create function overback_private.assert_transfer_accounting()
returns trigger language plpgsql set search_path='' as $fn$
begin
 if new.source_type='verified_transfer' and not exists(
 select 1 from public.order_transfers t join public.customer_orders o on o.id=t.order_id
 join overback_private.finance_destination_links m on m.destination_id=t.destination_id
 join overback_private.finance_subledger_lines s on s.journal_id=new.id and s.line_no=1 and s.subaccount_id=m.subaccount_id
 join overback_private.ledger_lines l on l.journal_id=s.journal_id and l.line_no=s.line_no
 join overback_private.ledger_lines c on c.journal_id=new.id and c.line_no=2
 where t.order_id=new.source_id and t.status='verified' and t.reviewed_by=new.actor_id
 and s.currency_code=t.currency_code and s.original_amount=t.verified_amount
 and s.rate_id is not distinct from (o.quote->>'rate_id')::uuid and s.yer_per_unit=(o.quote->>'yer_per_unit')::numeric
 and l.account_code='1110' and l.debit_yer=s.amount_yer and c.account_code='2200' and c.credit_yer=s.amount_yer and new.line_count=2)
 then raise exception 'transfer_subledger_incomplete' using errcode='23514';end if;
 return null;
end $fn$;
revoke all on function overback_private.assert_transfer_accounting() from public,anon,authenticated;
create constraint trigger transfer_accounting_complete after insert on overback_private.ledger_journals deferrable initially deferred for each row execute function overback_private.assert_transfer_accounting();



-- Source: supabase/proposals/stage-11c3-shipment-accounting.sql (blob 43502861e4fc348800d6e8cb06979f58d6220a31)
-- 11C3 candidate: inventory to transit, then exact physical return reversal.
-- No live cutover or revenue recognition. Acquire the shared accounting lock before order/stock locks.
create or replace function overback_private.dispatch_order(p_order uuid)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype; h overback_private.checkout_holds%rowtype;
 assignment_row public.delivery_assignments%rowtype; issue overback_private.order_stock_issues%rowtype;
 bal public.inventory_balances%rowtype; item record; batch record;
 v uuid; cumulative bigint; previous_cost numeric; cumulative_cost numeric; part_cost numeric;
begin
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'dispatch_requires_read_committed' using errcode='25000';end if;
 perform pg_advisory_xact_lock(994116);
 select * into o from public.customer_orders where id=p_order for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 select * into issue from overback_private.order_stock_issues where order_id=o.id;
 if found then
  if o.status='out_for_delivery' and issue.returned_at is null then return o.status;end if;
  raise exception 'order_already_issued' using errcode='22023';
 end if;
 if o.status<>'ready_for_dispatch' then raise exception 'invalid_order_state' using errcode='22023';end if;
 if o.payment_method='manual_transfer' and not exists(select 1 from public.order_transfers t where t.order_id=o.id and t.status='verified') then raise exception 'payment_not_verified' using errcode='22023';end if;
 select * into assignment_row from public.delivery_assignments where order_id=o.id;
 if not found then raise exception 'courier_required' using errcode='22023';end if;
 perform 1 from public.staff_memberships m join auth.users u on u.id=m.user_id where m.user_id=assignment_row.courier_id and m.role='courier' and m.active and u.email_confirmed_at is not null and not u.is_anonymous and (u.banned_until is null or u.banned_until<=now()) for share of m,u;
 if not found then raise exception 'courier_unavailable' using errcode='22023';end if;
 select * into h from overback_private.checkout_holds where id=o.hold_id for update;
 if not found or h.converted_at is null or h.released_at is not null or h.user_id<>o.customer_id then raise exception 'allocation_unavailable' using errcode='22023';end if;
 -- Match the immutable order lines exactly, including unexpected extra allocations.
 if not exists(select 1 from public.customer_order_lines where order_id=o.id) or exists(
  select 1 from (select l.variant_id,sum(a.quantity) as qty from overback_private.checkout_allocations a join public.inventory_lots l on l.id=a.lot_id where a.hold_id=h.id group by l.variant_id) allocated
  full join (select variant_id,quantity from public.customer_order_lines where order_id=o.id) lines on lines.variant_id=allocated.variant_id
  where allocated.qty is distinct from lines.quantity::bigint
 ) then raise exception 'allocation_mismatch' using errcode='22023';end if;
 -- Match existing reservation/receipt/stocktake lock order: all balance rows first, sorted by variant.
 for v in select variant_id from public.customer_order_lines where order_id=o.id order by variant_id loop
  update public.inventory_balances set quantity=quantity where variant_id=v;
  if not found then raise exception 'stock_unavailable' using errcode='22023';end if;
 end loop;
 for batch in select l.id,l.quantity,l.expires_on,a.quantity as allocated from overback_private.checkout_allocations a join public.inventory_lots l on l.id=a.lot_id where a.hold_id=h.id order by l.variant_id,l.id for update of l loop
  if batch.quantity<batch.allocated or batch.quantity<overback_private.held_quantity(batch.id) or batch.expires_on<(clock_timestamp() at time zone 'Asia/Aden')::date then raise exception 'stock_unavailable' using errcode='22023';end if;
 end loop;
 insert into overback_private.order_stock_issues(order_id,courier_id,issued_by) values(o.id,assignment_row.courier_id,auth.uid()) returning * into issue;
 -- Consume just this hold before reducing the lot. Existing lot trigger protects all other holds.
 -- The issue ledger distinguishes a consumed hold from a cancelled hold.
 update overback_private.checkout_holds set released_at=clock_timestamp() where id=h.id;
 for item in select variant_id,quantity from public.customer_order_lines where order_id=o.id order by variant_id loop
  select * into strict bal from public.inventory_balances where variant_id=item.variant_id for update;
  if bal.quantity<item.quantity or bal.quantity<>(select coalesce(sum(quantity),0) from public.inventory_lots where variant_id=item.variant_id) then raise exception 'invalid_stock_balance' using errcode='22023';end if;
  cumulative:=0;previous_cost:=0;
  -- Physical lots were allocated FEFO. Use current moving-average cost, not the acquisition price of a lot.
  -- Cumulative rounding ensures sum of per-lot snapshots equals the per-variant cost exactly.
  for batch in select l.id,a.quantity from overback_private.checkout_allocations a join public.inventory_lots l on l.id=a.lot_id where a.hold_id=h.id and l.variant_id=item.variant_id order by l.expires_on nulls last,l.received_at,l.id loop
   cumulative:=cumulative+batch.quantity;
   cumulative_cost:=case when cumulative=bal.quantity then bal.stock_value_yer else round(cumulative*bal.stock_value_yer/bal.quantity,6) end;
   part_cost:=cumulative_cost-previous_cost;
   insert into overback_private.order_stock_issue_lines(order_id,lot_id,variant_id,quantity,cost_yer) values(o.id,batch.id,item.variant_id,batch.quantity,part_cost);
   update public.inventory_lots set quantity=quantity-batch.quantity where id=batch.id;
   insert into public.inventory_movements(variant_id,lot_id,kind,quantity_delta,value_delta_yer,reason,actor_id,request_id)
    values(item.variant_id,batch.id,'order_issue',-batch.quantity,-part_cost,'تسليم طلب للمندوب',auth.uid(),issue.issue_request_id);
   previous_cost:=cumulative_cost;
  end loop;
  if cumulative<>item.quantity then raise exception 'allocation_mismatch' using errcode='22023';end if;
  update public.inventory_balances set quantity=quantity-item.quantity,stock_value_yer=stock_value_yer-previous_cost,updated_at=clock_timestamp() where variant_id=item.variant_id;
 end loop;
 update public.customer_orders set status='out_for_delivery',updated_at=clock_timestamp() where id=o.id;
 insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(o.id,auth.uid(),o.status,'out_for_delivery','stock_dispatched');
 return 'out_for_delivery';
end $fn$;

create or replace function overback_private.return_dispatched_order(p_order uuid,p_reason text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype; issue overback_private.order_stock_issues%rowtype;
 item record; v uuid; why text:=btrim(p_reason);
begin
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'dispatch_requires_read_committed' using errcode='25000';end if;
 if why is null or char_length(why) not between 3 and 500 then raise exception 'invalid_return_reason' using errcode='22023';end if;
 perform pg_advisory_xact_lock(994116);
 select * into o from public.customer_orders where id=p_order for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 select * into issue from overback_private.order_stock_issues where order_id=o.id for update;
 if not found then raise exception 'issue_unavailable' using errcode='22023';end if;
 if issue.returned_at is not null then
  if o.status='returned_to_warehouse' and issue.return_reason=why then return o.status;end if;
  raise exception 'return_conflict' using errcode='22023';
 end if;
 if o.status<>'delivery_failed' then raise exception 'invalid_order_state' using errcode='22023';end if;
 for v in select distinct variant_id from overback_private.order_stock_issue_lines where order_id=o.id order by 1 loop
  update public.inventory_balances set quantity=quantity where variant_id=v;
  if not found then raise exception 'stock_unavailable' using errcode='22023';end if;
 end loop;
 update overback_private.order_stock_issues set return_request_id=gen_random_uuid(),returned_by=auth.uid(),returned_at=clock_timestamp(),return_reason=why where order_id=o.id returning * into issue;
 for item in select * from overback_private.order_stock_issue_lines where order_id=o.id order by variant_id,lot_id loop
  -- Retain original lot/expiry and restore exactly the historical issued cost.
  update public.inventory_lots set quantity=quantity+item.quantity where id=item.lot_id and variant_id=item.variant_id;
  if not found then raise exception 'lot_unavailable' using errcode='22023';end if;
  update public.inventory_balances set quantity=quantity+item.quantity,stock_value_yer=stock_value_yer+item.cost_yer,updated_at=clock_timestamp() where variant_id=item.variant_id;
  insert into public.inventory_movements(variant_id,lot_id,kind,quantity_delta,value_delta_yer,reason,actor_id,request_id)
   values(item.variant_id,item.lot_id,'order_return',item.quantity,item.cost_yer,why,auth.uid(),issue.return_request_id);
 end loop;
 update public.customer_orders set status='returned_to_warehouse',updated_at=clock_timestamp() where id=o.id;
 insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(o.id,auth.uid(),o.status,'returned_to_warehouse','stock_physically_returned');
 return 'returned_to_warehouse';
end $fn$;

-- Match authoritative issue snapshots to every movement, not merely the sum.
create function overback_private.shipment_accounting_cost(p_order uuid,p_return boolean)
returns numeric language plpgsql stable security invoker set search_path='' as $fn$
declare i overback_private.order_stock_issues%rowtype; req uuid; actor uuid; k text; sign integer; cost numeric;
begin
 select * into strict i from overback_private.order_stock_issues where order_id=p_order;
 req:=case when p_return then i.return_request_id else i.issue_request_id end;
 actor:=case when p_return then i.returned_by else i.issued_by end;
 k:=case when p_return then 'order_return' else 'order_issue' end;
 sign:=case when p_return then 1 else -1 end;
 if req is null or actor is null or not exists(select 1 from overback_private.order_stock_issue_lines where order_id=p_order)
 or exists(
 select 1 from (select lot_id,variant_id,quantity,cost_yer from overback_private.order_stock_issue_lines where order_id=p_order) s
 full join (select lot_id,variant_id,count(*) as n,sum(quantity_delta) as qty,sum(value_delta_yer) as value_yer,bool_and(actor_id=actor and kind=k) as valid from public.inventory_movements where request_id=req group by lot_id,variant_id) m using(lot_id,variant_id)
 where m.n is distinct from 1::bigint or m.valid is distinct from true or m.qty is distinct from sign*s.quantity::bigint or m.value_yer is distinct from sign*s.cost_yer
 ) then raise exception 'shipment_accounting_source_mismatch' using errcode='23514';end if;
 select sum(cost_yer) into cost from overback_private.order_stock_issue_lines where order_id=p_order;
 return cost;
end $fn$;
revoke all on function overback_private.shipment_accounting_cost(uuid,boolean) from public,anon,authenticated;

create function overback_private.post_shipment_accounting()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare i overback_private.order_stock_issues%rowtype; cost numeric; orig overback_private.ledger_journals%rowtype;
begin
 if new.status=old.status or new.status not in ('out_for_delivery','returned_to_warehouse') or not exists(select 1 from overback_private.accounting_cutover) then return new;end if;
 select * into strict i from overback_private.order_stock_issues where order_id=new.id;
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if new.status='out_for_delivery' then
  if old.status<>'ready_for_dispatch' or i.issued_by is distinct from auth.uid() or i.returned_at is not null then raise exception 'shipment_accounting_source_mismatch' using errcode='23514';end if;
  if new.payment_method='manual_transfer' and not exists(select 1 from overback_private.ledger_journals where source_type='verified_transfer' and source_id=new.id and reversal_of is null) then raise exception 'transfer_accounting_required' using errcode='22023';end if;
  cost:=overback_private.shipment_accounting_cost(new.id,false);
  if cost>0 then
   perform overback_private.post_journal('stock_dispatch',new.id,'نقل البضاعة إلى عهدة المندوب',i.issued_by,jsonb_build_array(
    jsonb_build_object('account','1210','debit',cost::text,'credit','0'),jsonb_build_object('account','1200','debit','0','credit',cost::text)));
  end if;
 else
  if old.status<>'delivery_failed' or i.returned_by is distinct from auth.uid() or i.returned_at is null or not exists(select 1 from overback_private.delivery_outcomes where order_id=new.id and outcome='delivery_failed') then raise exception 'shipment_accounting_source_mismatch' using errcode='23514';end if;
  cost:=overback_private.shipment_accounting_cost(new.id,true);
  select * into orig from overback_private.ledger_journals where source_type='stock_dispatch' and source_id=new.id;
  if cost=0 then
   if found then raise exception 'zero_cost_dispatch_mismatch' using errcode='23514';end if;
  else
   if not found or orig.total_yer<>cost or orig.reversal_of is not null then raise exception 'dispatch_accounting_required' using errcode='23514';end if;
   perform overback_private.post_journal('stock_return',new.id,'إعادة البضاعة من عهدة المندوب',i.returned_by,jsonb_build_array(
    jsonb_build_object('account','1210','debit','0','credit',cost::text),jsonb_build_object('account','1200','debit',cost::text,'credit','0')),orig.id);
  end if;
 end if;
 return new;
end $fn$;
revoke all on function overback_private.post_shipment_accounting() from public,anon,authenticated;
create trigger shipment_accounting_on_status after update of status on public.customer_orders for each row execute function overback_private.post_shipment_accounting();

-- Defense in depth: committed shipment journals must match physical issue/return and exact accounts.
create function overback_private.assert_shipment_accounting()
returns trigger language plpgsql set search_path='' as $fn$
declare i overback_private.order_stock_issues%rowtype; cost numeric; is_return boolean;
begin
 if new.source_type not in ('stock_dispatch','stock_return') then return null;end if;
 is_return:=new.source_type='stock_return';
 select * into strict i from overback_private.order_stock_issues where order_id=new.source_id;
 cost:=overback_private.shipment_accounting_cost(new.source_id,is_return);
 if new.total_yer<>cost or new.line_count<>2
 or new.actor_id is distinct from (case when is_return then i.returned_by else i.issued_by end)
 or not exists(select 1 from overback_private.ledger_lines where journal_id=new.id and line_no=1 and account_code='1210' and (case when is_return then credit_yer else debit_yer end)=cost)
 or not exists(select 1 from overback_private.ledger_lines where journal_id=new.id and line_no=2 and account_code='1200' and (case when is_return then debit_yer else credit_yer end)=cost)
 or (is_return and not exists(select 1 from overback_private.ledger_journals j where j.id=new.reversal_of and j.source_type='stock_dispatch' and j.source_id=new.source_id))
 or (not is_return and new.reversal_of is not null) then raise exception 'shipment_journal_mismatch' using errcode='23514';end if;
 return null;
end $fn$;
revoke all on function overback_private.assert_shipment_accounting() from public,anon,authenticated;
create constraint trigger shipment_journal_complete after insert on overback_private.ledger_journals deferrable initially deferred for each row execute function overback_private.assert_shipment_accounting();



-- Source: supabase/proposals/stage-11c4-delivery-accounting.sql (blob 22fd41e09a2fc90d62fd8c237f54d1cb1e28cf5a)
-- 11C4 candidate: actual delivery recognizes revenue and cost, never dispatch or failure.
-- Preserve original collection amount and exact six-decimal base equivalent.
alter table overback_private.courier_collections alter column amount_yer type numeric(26,6);
create trigger delivery_outcome_immutable before update or delete on overback_private.delivery_outcomes for each row execute function overback_private.ledger_immutable();
create trigger courier_collection_immutable before update or delete on overback_private.courier_collections for each row execute function overback_private.ledger_immutable();

-- Authoritative frozen checkout rate; total from the actual display currency charge.
-- Allocate delivery's rounded equivalent first, and the remaining exact total to product revenue.
create function overback_private.delivery_accounting_values(p_order uuid)
returns table(total_value numeric,products_value numeric,delivery_value numeric,original_value numeric,rate_value numeric,rate_key uuid)
language plpgsql stable security invoker set search_path='' as $fn$
declare o public.customer_orders%rowtype; pd numeric; dd numeric; line_total numeric;
begin
 select * into strict o from public.customer_orders where id=p_order;
 rate_value:=(o.quote->>'yer_per_unit')::numeric;rate_key:=(o.quote->>'rate_id')::uuid;
 original_value:=o.total_display;
 pd:=(o.quote->>'products_display')::numeric;dd:=(o.quote->>'delivery_display')::numeric;
 select sum(quantity*unit_display) into line_total from public.customer_order_lines where order_id=p_order;
 if rate_value is null or rate_value<=0 or pd is null or dd is null or pd<0 or dd<0 or original_value<=0
 or line_total is distinct from pd or original_value is distinct from pd+dd or original_value is distinct from (o.quote->>'total_display')::numeric
 or o.quote->>'currency' is distinct from o.currency_code
 or (o.currency_code='YER' and (rate_value<>1 or rate_key is not null))
 or (o.currency_code<>'YER' and not exists(select 1 from overback_private.exchange_rate_history h where h.id=rate_key and h.region_id=o.region_id and h.currency_code=o.currency_code and h.yer_per_unit=rate_value))
 then raise exception 'delivery_accounting_quote_mismatch' using errcode='23514';end if;
 total_value:=round(original_value*rate_value,6);
 delivery_value:=round(dd*rate_value,6);
 products_value:=total_value-delivery_value;
 if total_value<=0 or products_value<0 or delivery_value<0 then raise exception 'delivery_accounting_zero_or_negative' using errcode='22023';end if;
 return next;
end $fn$;
revoke all on function overback_private.delivery_accounting_values(uuid) from public,anon,authenticated;

create or replace function overback_private.record_delivery(p_order uuid,p_outcome text,p_amount text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype;i overback_private.order_stock_issues%rowtype;
 prior overback_private.delivery_outcomes%rowtype; why text:=btrim(p_note); amount numeric;
begin
 if not overback_private.courier_access() then raise exception 'courier_access_denied' using errcode='42501';end if;
 if p_outcome is null or p_outcome not in ('delivered','delivery_failed') or why is null or char_length(why) not between 3 and 500 or p_amount is null or p_amount !~ '^[0-9]{1,24}(\.[0-9]{1,2})?$' then raise exception 'invalid_delivery' using errcode='22023';end if;
 amount:=p_amount::numeric;
 perform pg_advisory_xact_lock(994116);
 select * into o from public.customer_orders where id=p_order for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 select * into i from overback_private.order_stock_issues where order_id=o.id and courier_id=auth.uid();
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 if amount<>(case when p_outcome='delivered' and o.payment_method='cash_on_delivery' then o.total_display else 0 end) then raise exception 'collection_mismatch' using errcode='22023';end if;
 select * into prior from overback_private.delivery_outcomes where order_id=o.id;
 if found then
  if prior.outcome=p_outcome and prior.note=why and prior.courier_id=auth.uid() then return prior.outcome;end if;
  raise exception 'delivery_conflict' using errcode='22023';
 end if;
 if o.status<>'out_for_delivery' or i.returned_at is not null then raise exception 'invalid_order_state' using errcode='22023';end if;
 if o.payment_method='manual_transfer' and not exists(select 1 from public.order_transfers t where t.order_id=o.id and t.status='verified') then raise exception 'payment_not_verified' using errcode='22023';end if;
 insert into overback_private.delivery_outcomes(order_id,courier_id,outcome,note) values(o.id,auth.uid(),p_outcome,why);
 if p_outcome='delivered' and o.payment_method='cash_on_delivery' then
  insert into overback_private.courier_collections(order_id,courier_id,currency_code,amount,amount_yer) values(o.id,auth.uid(),o.currency_code,amount,case when exists(select 1 from overback_private.accounting_cutover) then (select v.total_value from overback_private.delivery_accounting_values(o.id) v) else o.total_yer end);
 end if;
 update public.customer_orders set status=p_outcome,updated_at=clock_timestamp() where id=o.id;
 insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(o.id,auth.uid(),o.status,p_outcome,'courier_outcome');
 return p_outcome;
end $fn$;

-- Derive the whole journal from immutable delivery, shipment, payment and order snapshots.
create function overback_private.delivery_journal_lines(p_order uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $fn$
declare o public.customer_orders%rowtype; d overback_private.delivery_outcomes%rowtype; i overback_private.order_stock_issues%rowtype;
 v record; cost numeric; account text; lines jsonb; prior uuid;
begin
 select * into strict o from public.customer_orders where id=p_order;
 select * into strict d from overback_private.delivery_outcomes where order_id=p_order;
 select * into strict i from overback_private.order_stock_issues where order_id=p_order;
 if o.status<>'delivered' or d.outcome<>'delivered' or d.courier_id<>i.courier_id or i.returned_at is not null then raise exception 'delivery_accounting_source_mismatch' using errcode='23514';end if;
 select * into strict v from overback_private.delivery_accounting_values(p_order);
 cost:=overback_private.shipment_accounting_cost(p_order,false);
 if cost>0 and not exists(select 1 from overback_private.ledger_journals j where j.source_type='stock_dispatch' and j.source_id=p_order and j.total_yer=cost and j.reversal_of is null and not exists(select 1 from overback_private.ledger_journals r where r.reversal_of=j.id)) then raise exception 'delivery_dispatch_journal_required' using errcode='23514';end if;
 if o.payment_method='manual_transfer' then
  if exists(select 1 from overback_private.courier_collections where order_id=p_order) or not exists(
   select 1 from public.order_transfers t join overback_private.ledger_journals j on j.source_type='verified_transfer' and j.source_id=t.order_id
   join overback_private.ledger_lines l on l.journal_id=j.id and l.account_code='2200'
   where t.order_id=p_order and t.status='verified' and t.currency_code=o.currency_code and t.verified_amount=v.original_value
   and l.credit_yer=v.total_value and j.total_yer=v.total_value and j.reversal_of is null
   and not exists(select 1 from overback_private.ledger_journals r where r.reversal_of=j.id)
  ) then raise exception 'delivery_advance_journal_required' using errcode='23514';end if;
  account:='2200';
 elsif o.payment_method='cash_on_delivery' then
  if not exists(select 1 from overback_private.courier_collections c where c.order_id=p_order and c.courier_id=d.courier_id and c.currency_code=o.currency_code and c.amount=v.original_value and c.amount_yer=v.total_value) then raise exception 'delivery_collection_mismatch' using errcode='23514';end if;
  account:='1120';
 else raise exception 'delivery_payment_unsupported' using errcode='22023';
 end if;
 lines:=jsonb_build_array(jsonb_build_object('account',account,'debit',v.total_value,'credit',0));
 if v.products_value>0 then lines:=lines||jsonb_build_array(jsonb_build_object('account','4100','debit',0,'credit',v.products_value));end if;
 if v.delivery_value>0 then lines:=lines||jsonb_build_array(jsonb_build_object('account','4110','debit',0,'credit',v.delivery_value));end if;
 if cost>0 then lines:=lines||jsonb_build_array(jsonb_build_object('account','5100','debit',cost,'credit',0),jsonb_build_object('account','1210','debit',0,'credit',cost));end if;
 return lines;
end $fn$;
revoke all on function overback_private.delivery_journal_lines(uuid) from public,anon,authenticated;
create function overback_private.post_delivery_accounting()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if new.status=old.status or new.status<>'delivered' or not exists(select 1 from overback_private.accounting_cutover) then return new;end if;
 if old.status<>'out_for_delivery' or not overback_private.courier_access() or not exists(select 1 from overback_private.delivery_outcomes where order_id=new.id and courier_id=auth.uid() and outcome='delivered') then raise exception 'delivery_accounting_source_mismatch' using errcode='23514';end if;
 perform overback_private.post_journal('order_delivery',new.id,'إيراد الطلب وتكلفة البضاعة عند التسليم',auth.uid(),overback_private.delivery_journal_lines(new.id));
 return new;
end $fn$;
revoke all on function overback_private.post_delivery_accounting() from public,anon,authenticated;
create trigger delivery_accounting_on_status after update of status on public.customer_orders for each row execute function overback_private.post_delivery_accounting();

create function overback_private.assert_delivery_accounting()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare actual jsonb;
begin
 if new.source_type<>'order_delivery' then return null;end if;
 select jsonb_agg(jsonb_build_object('account',account_code,'debit',debit_yer,'credit',credit_yer) order by line_no) into actual from overback_private.ledger_lines where journal_id=new.id;
 if new.reversal_of is not null or actual is distinct from overback_private.delivery_journal_lines(new.source_id)
 or not exists(select 1 from overback_private.delivery_outcomes where order_id=new.source_id and courier_id=new.actor_id and outcome='delivered') then raise exception 'delivery_journal_mismatch' using errcode='23514';end if;
 return null;
end $fn$;
revoke all on function overback_private.assert_delivery_accounting() from public,anon,authenticated;
create constraint trigger delivery_journal_complete after insert on overback_private.ledger_journals deferrable initially deferred for each row execute function overback_private.assert_delivery_accounting();



-- Source: supabase/proposals/stage-11c5-settlement-accounting.sql (blob be05a8249b414f0dc773db4e8f337babea8a0c63)
-- 11C5 candidate: explicit receiving cash drawer for physical handover, exact same currency.
-- No bank deposit or currency exchange inferred from a courier handing over cash.
create table overback_private.courier_settlement_postings(
 order_id uuid primary key references overback_private.courier_settlements(order_id) on delete restrict,
 journal_id uuid not null unique references overback_private.ledger_journals(id) on delete restrict,
 subaccount_id uuid not null references overback_private.finance_subaccounts(id) on delete restrict
);
alter table overback_private.courier_settlement_postings enable row level security;
revoke all on overback_private.courier_settlement_postings from public,anon,authenticated;
create trigger settlement_posting_immutable before update or delete on overback_private.courier_settlement_postings for each row execute function overback_private.ledger_immutable();
create trigger courier_settlement_immutable before update or delete on overback_private.courier_settlements for each row execute function overback_private.ledger_immutable();

create or replace function overback_private.settle_collection(p_order uuid,p_amount text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare c overback_private.courier_collections%rowtype; prior overback_private.courier_settlements%rowtype; amount numeric; why text:=btrim(p_note);
begin
 if not overback_private.payment_manager() then raise exception 'payment_access_denied' using errcode='42501';end if;
 if p_amount is null or p_amount !~ '^[0-9]{1,24}(\.[0-9]{1,2})?$' or why is null or char_length(why) not between 3 and 500 then raise exception 'invalid_settlement' using errcode='22023';end if;
 amount:=p_amount::numeric;
 perform pg_advisory_xact_lock(994116);
 if exists(select 1 from overback_private.accounting_cutover) then raise exception 'receiving_account_required' using errcode='22023';end if;
 select * into c from overback_private.courier_collections where order_id=p_order for update;
 if not found or amount<>c.amount then raise exception 'collection_mismatch' using errcode='22023';end if;
 select * into prior from overback_private.courier_settlements where order_id=p_order;
 if found then
  if prior.received_amount=amount and prior.note=why then return 'settled';end if;
  raise exception 'settlement_conflict' using errcode='22023';
 end if;
 insert into overback_private.courier_settlements(order_id,received_by,received_amount,note) values(p_order,auth.uid(),amount,why);
 return 'settled';
end $fn$;

create function overback_private.settle_accounted_collection(p_order uuid,p_account uuid,p_amount text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare c overback_private.courier_collections%rowtype; s overback_private.courier_settlements%rowtype;
 a overback_private.finance_subaccounts%rowtype; v record; jid uuid; amt numeric; why text:=btrim(p_note);
begin
 if not overback_private.payment_manager() then raise exception 'payment_access_denied' using errcode='42501';end if;
 if p_order is null or p_account is null or p_amount is null or p_amount !~ '^[0-9]{1,24}(\.[0-9]{1,2})?$' or why is null or char_length(why) not between 3 and 500 then raise exception 'invalid_settlement' using errcode='22023';end if;
 amt:=p_amount::numeric;
 perform pg_advisory_xact_lock(994116);
 if not exists(select 1 from overback_private.accounting_cutover) then raise exception 'accounting_not_enabled' using errcode='22023';end if;
 select * into c from overback_private.courier_collections where order_id=p_order for update;
 if not found or amt<>c.amount then raise exception 'collection_mismatch' using errcode='22023';end if;
 select * into s from overback_private.courier_settlements where order_id=p_order;
 if found then
  if s.received_amount=amt and s.note=why and exists(select 1 from overback_private.courier_settlement_postings where order_id=p_order and subaccount_id=p_account) then return 'settled';end if;
  raise exception 'settlement_conflict' using errcode='22023';
 end if;
 select * into a from overback_private.finance_subaccounts where id=p_account;
 if not found or a.kind<>'cash' or a.currency_code<>c.currency_code or overback_private.finance_account_state(a.id)<>'active' then raise exception 'settlement_cash_account_required' using errcode='22023';end if;
 select * into strict v from overback_private.delivery_accounting_values(p_order);
 if c.amount<>v.original_value or c.amount_yer<>v.total_value or not exists(
  select 1 from overback_private.ledger_journals j join overback_private.ledger_lines l on l.journal_id=j.id
  where j.source_type='order_delivery' and j.source_id=p_order and j.reversal_of is null and j.actor_id=c.courier_id
  and l.account_code='1120' and l.debit_yer=c.amount_yer
  and not exists(select 1 from overback_private.ledger_journals r where r.reversal_of=j.id)
 ) then raise exception 'settlement_delivery_journal_required' using errcode='23514';end if;
 insert into overback_private.courier_settlements(order_id,received_by,received_amount,note) values(p_order,auth.uid(),amt,why);
 jid:=overback_private.post_journal('courier_settlement',p_order,'استلام النقد من عهدة المندوب',auth.uid(),jsonb_build_array(
 jsonb_build_object('account','1100','debit',c.amount_yer,'credit',0),
 jsonb_build_object('account','1120','debit',0,'credit',c.amount_yer)));
 insert into overback_private.finance_subledger_lines(journal_id,line_no,subaccount_id,currency_code,original_amount,rate_id,yer_per_unit,amount_yer)
 values(jid,1,a.id,c.currency_code,amt,v.rate_key,v.rate_value,c.amount_yer);
 insert into overback_private.courier_settlement_postings(order_id,journal_id,subaccount_id) values(p_order,jid,a.id);
 return 'settled';
end $fn$;
revoke all on function overback_private.settle_accounted_collection(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function overback_private.settle_accounted_collection(uuid,uuid,text,text) to authenticated;
create function public.overback_settle_accounted_collection(p_order uuid,p_account uuid,p_amount text,p_note text)
returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.settle_accounted_collection(p_order,p_account,p_amount,p_note) $fn$;
revoke all on function public.overback_settle_accounted_collection(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.overback_settle_accounted_collection(uuid,uuid,text,text) to authenticated;

-- Shared completeness check for both settlement row and journal, deferred until subledger exists.
create function overback_private.assert_courier_settlement_accounting()
returns trigger language plpgsql set search_path='' as $fn$
declare oid uuid;
begin
 if tg_table_name='ledger_journals' then
  if new.source_type<>'courier_settlement' then return null;end if;
  oid:=new.source_id;
 else
  if not exists(select 1 from overback_private.accounting_cutover) then return null;end if;
  oid:=new.order_id;
 end if;
 if not exists(
 select 1 from overback_private.courier_settlements t
 join overback_private.courier_collections c on c.order_id=t.order_id
 join overback_private.courier_settlement_postings p on p.order_id=t.order_id
 join overback_private.ledger_journals j on j.id=p.journal_id and j.source_id=t.order_id and j.source_type='courier_settlement'
 join overback_private.finance_subaccounts a on a.id=p.subaccount_id
 join overback_private.finance_subledger_lines s on s.journal_id=j.id and s.line_no=1 and s.subaccount_id=a.id
 join overback_private.ledger_lines d on d.journal_id=j.id and d.line_no=1
 join overback_private.ledger_lines l on l.journal_id=j.id and l.line_no=2
 join public.customer_orders o on o.id=t.order_id
 where t.order_id=oid and j.actor_id=t.received_by and j.line_count=2 and j.reversal_of is null
 and t.received_amount=c.amount and a.kind='cash' and a.currency_code=c.currency_code and s.currency_code=c.currency_code
 and s.original_amount=c.amount and s.amount_yer=c.amount_yer and s.rate_id is not distinct from (o.quote->>'rate_id')::uuid
 and s.yer_per_unit=(o.quote->>'yer_per_unit')::numeric
 and d.account_code='1100' and d.debit_yer=c.amount_yer and l.account_code='1120' and l.credit_yer=c.amount_yer
 ) then raise exception 'settlement_journal_incomplete' using errcode='23514';end if;
 return null;
end $fn$;
revoke all on function overback_private.assert_courier_settlement_accounting() from public,anon,authenticated;
create constraint trigger accounted_settlement_complete after insert on overback_private.courier_settlements deferrable initially deferred for each row execute function overback_private.assert_courier_settlement_accounting();
create constraint trigger settlement_journal_complete after insert on overback_private.ledger_journals deferrable initially deferred for each row execute function overback_private.assert_courier_settlement_accounting();

-- Finance-only read model. An absent/disabled cutover must disable the new UI.
create function overback_private.settlement_cash_options()
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.payment_manager() then raise exception 'finance_access_denied' using errcode='42501';end if;
 return jsonb_build_object('enabled',exists(select 1 from overback_private.accounting_cutover),'accounts',coalesce((select jsonb_agg(to_jsonb(q) order by q.currency_code,q.label,q.id) from (
 select a.id,a.label,a.currency_code from overback_private.finance_subaccounts a where a.kind='cash' and overback_private.finance_account_state(a.id)='active'
 order by a.currency_code,a.label,a.id limit 151
 )q),'[]'::jsonb));
end $fn$;
revoke all on function overback_private.settlement_cash_options() from public,anon,authenticated;
grant execute on function overback_private.settlement_cash_options() to authenticated;
create function public.overback_settlement_cash_options()
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.settlement_cash_options() $fn$;
revoke all on function public.overback_settlement_cash_options() from public,anon,authenticated;
grant execute on function public.overback_settlement_cash_options() to authenticated;

create or replace function overback_private.collection_queue(p_settled boolean,p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.payment_manager() then raise exception 'payment_access_denied' using errcode='42501';end if;
 if p_settled is null or p_page is null or p_page not between 0 and 10000 then raise exception 'invalid_queue' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q)) from (
  select c.order_id,c.courier_id,coalesce(p.display_name,u.email) as courier_label,c.currency_code,c.amount::text as amount,c.amount_yer::text as amount_yer,c.collected_at,
   s.received_amount::text as received_amount,s.received_at,s.note, a.label as receiving_account_label
  from overback_private.courier_collections c join auth.users u on u.id=c.courier_id left join public.customer_profiles p on p.user_id=c.courier_id
  left join overback_private.courier_settlements s on s.order_id=c.order_id
  left join overback_private.courier_settlement_postings sp on sp.order_id=s.order_id
  left join overback_private.finance_subaccounts a on a.id=sp.subaccount_id
  where (s.order_id is not null)=p_settled order by c.collected_at,c.order_id limit 21 offset p_page*20
 )q),'[]'::jsonb);
end $fn$;



-- Source: supabase/proposals/stage-11d1-owner-accounting-actions.sql (blob 891877a6490d6868f56ad5d6cd5d52201658a008)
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



-- Source: supabase/proposals/stage-11d2a-accounting-cutover.sql (blob 18a45260ce42820ca4cee2171bf7a244b888b7bc)
-- 11D2A: commercial guard and internally qualified, owner-only cutover.
-- No public activation RPC. All gates fail closed until a real cutover row exists.
create function overback_private.require_commercial_accounting()
returns void language plpgsql volatile security invoker set search_path='' as $fn$
begin
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'accounting_requires_read_committed' using errcode='25000';end if;
 perform pg_advisory_xact_lock(994116);
 if not exists(select 1 from overback_private.accounting_cutover) then raise exception 'accounting_not_enabled' using errcode='22023';end if;
end $fn$;
revoke all on function overback_private.require_commercial_accounting() from public,anon,authenticated;

create or replace function overback_private.reserve_checkout(p_request_id uuid,p_address uuid,p_currency text,p_lines jsonb,p_expected_quote jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); prior overback_private.checkout_holds%rowtype;
 fresh jsonb; h uuid; until_at timestamptz; v uuid; item jsonb; batch record; remaining integer; take_qty integer;
begin
 if not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'checkout_requires_read_committed' using errcode='25000';end if;
 if p_request_id is null or jsonb_typeof(p_lines) is distinct from 'array'
 or jsonb_typeof(p_expected_quote) is distinct from 'object' then raise exception 'invalid_hold' using errcode='22023';end if;
 if jsonb_array_length(p_lines) not between 1 and 30 or octet_length(p_lines::text)>10000
 or octet_length(p_expected_quote::text)>20000 then raise exception 'invalid_hold' using errcode='22023';end if;
 perform overback_private.require_commercial_accounting();
 perform pg_advisory_xact_lock(hashtextextended(actor::text,847201));
 select * into prior from overback_private.checkout_holds where user_id=actor and request_id=p_request_id;
 if found then
  if prior.request_lines<>p_lines or prior.quote<>p_expected_quote
   or prior.quote->>'address_id' is distinct from p_address::text
   or prior.quote->>'currency' is distinct from p_currency then raise exception 'hold_request_conflict' using errcode='22023';end if;
  return jsonb_build_object('hold_id',prior.id,'expires_at',prior.expires_at,'quote',prior.quote,
   'active',prior.released_at is null and prior.converted_at is null and prior.expires_at>clock_timestamp());
 end if;
 if exists(select 1 from overback_private.checkout_holds where user_id=actor and released_at is null and converted_at is null and expires_at>clock_timestamp())
 then raise exception 'active_hold_exists' using errcode='22023';end if;
 -- Lock balance rows before checking current availability. Inventory writes follow the same order.
 for v in select distinct (value->>'variant_id')::uuid from jsonb_array_elements(p_lines) order by 1 loop
  -- Touch the balance version as well as acquiring its lock: concurrent higher-isolation
  -- stock writers must not proceed on a snapshot predating a committed hold.
  update public.inventory_balances set quantity=quantity where variant_id=v;
  if not found then raise exception 'insufficient_stock' using errcode='22023';end if;
 end loop;
 if (statement_timestamp() at time zone 'Asia/Aden')::date<>(clock_timestamp() at time zone 'Asia/Aden')::date then raise exception 'retry_hold' using errcode='22023';end if;
 fresh:=overback_private.checkout_quote(p_address,p_currency,p_lines);
 if fresh is distinct from p_expected_quote then raise exception 'quote_changed' using errcode='22023';end if;
 until_at:=least(clock_timestamp()+interval '15 minutes',((clock_timestamp() at time zone 'Asia/Aden')::date+1)::timestamp at time zone 'Asia/Aden');
 if until_at<=clock_timestamp() then raise exception 'retry_hold' using errcode='22023';end if;
 insert into overback_private.checkout_holds(user_id,request_id,quote,request_lines,expires_at)
 values(actor,p_request_id,fresh,p_lines,until_at) returning id into h;
 for item in select value from jsonb_array_elements(fresh->'lines') loop
  v:=(item->>'variant_id')::uuid;remaining:=(item->>'quantity')::integer;
  for batch in select l.id,l.quantity-overback_private.held_quantity(l.id) as free_qty
   from public.inventory_lots l where l.variant_id=v and l.quantity>0
   and (l.expires_on is null or l.expires_on >= (statement_timestamp() at time zone 'Asia/Aden')::date)
   order by l.expires_on asc nulls last,l.received_at,l.id for update of l
  loop
   take_qty:=least(remaining,greatest(batch.free_qty,0))::integer;
   if take_qty>0 then
    insert into overback_private.checkout_allocations(hold_id,lot_id,quantity) values(h,batch.id,take_qty);
    remaining:=remaining-take_qty;
   end if;
   exit when remaining=0;
  end loop;
  if remaining<>0 then raise exception 'insufficient_stock' using errcode='22023';end if;
 end loop;
 if until_at<=clock_timestamp() then raise exception 'retry_hold' using errcode='22023';end if;
 return jsonb_build_object('hold_id',h,'expires_at',until_at,'quote',fresh,'active',true);
end $fn$;

create or replace function overback_private.place_order(p_hold uuid,p_destination uuid)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); h overback_private.checkout_holds%rowtype; existing uuid; order_key uuid;
 addr jsonb; item jsonb; v uuid; product record; destination public.payment_destinations%rowtype; method text;
begin
 if not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'checkout_requires_read_committed' using errcode='25000';end if;
 perform overback_private.require_commercial_accounting();
 perform pg_advisory_xact_lock(994115);
 perform pg_advisory_xact_lock(hashtextextended(actor::text,847201));
 select id into existing from public.customer_orders where hold_id=p_hold and customer_id=actor;
 if found then
  if not exists(select 1 from public.customer_orders o left join public.order_transfers t on t.order_id=o.id where o.id=existing and ((p_destination is null and o.payment_method='cash_on_delivery') or (p_destination is not null and o.payment_method='manual_transfer' and t.destination_id=p_destination))) then raise exception 'order_payment_conflict' using errcode='22023';end if;
  return existing;
 end if;
 select * into h from overback_private.checkout_holds where id=p_hold and user_id=actor for update;
 if not found or h.released_at is not null or h.converted_at is not null or h.expires_at<=clock_timestamp() then raise exception 'hold_unavailable' using errcode='22023';end if;
 method:=case when p_destination is null then 'cash_on_delivery' else 'manual_transfer' end;
 if p_destination is not null then
  if exists(select 1 from public.customer_orders o join public.order_transfers t on t.order_id=o.id where o.customer_id=actor and o.status='pending_confirmation' and t.status in ('awaiting_proof','submitted')) then raise exception 'pending_transfer_exists' using errcode='22023';end if;
  select * into destination from public.payment_destinations d where d.id=p_destination and d.active and exists(select 1 from public.currencies c where c.code=d.currency_code and c.enabled) and d.currency_code=h.quote->>'currency' and (d.region_id is null or d.region_id=(h.quote->>'region_id')::uuid) for share;
  if not found then raise exception 'payment_destination_unavailable' using errcode='22023';end if;
  if not exists(select 1 from overback_private.finance_destination_links l join overback_private.finance_subaccounts s on s.id=l.subaccount_id where l.destination_id=destination.id and s.kind=destination.kind and s.currency_code=destination.currency_code and overback_private.finance_account_state(s.id)='active') then raise exception 'payment_destination_account_unavailable' using errcode='22023';end if;
 elsif not exists(select 1 from overback_private.finance_subaccounts s where s.kind='cash' and s.currency_code=h.quote->>'currency' and overback_private.finance_account_state(s.id)='active') then raise exception 'collection_cash_account_unavailable' using errcode='22023';
 end if;
 -- Lock all stock variants using the same order as receipts, damage and reservation.
 for v in select distinct l.variant_id from overback_private.checkout_allocations a join public.inventory_lots l on l.id=a.lot_id where a.hold_id=h.id order by 1 loop
  update public.inventory_balances set quantity=quantity where variant_id=v;
  if not found then raise exception 'stock_unavailable' using errcode='22023';end if;
 end loop;
 if h.expires_at<=clock_timestamp() then raise exception 'hold_unavailable' using errcode='22023';end if;
 if exists(select 1 from overback_private.checkout_allocations a join public.inventory_lots l on l.id=a.lot_id where a.hold_id=h.id and (l.quantity<overback_private.held_quantity(l.id) or l.expires_on<(clock_timestamp() at time zone 'Asia/Aden')::date)) then raise exception 'stock_unavailable' using errcode='22023';end if;
 select jsonb_build_object('address_id',d.id,'recipient',d.recipient,'phone',d.phone,'details',d.details,'area_id',a.id,'area_name',a.name_ar,'region_id',r.id,'region_name',r.name_ar)
 into addr from public.customer_addresses d join public.delivery_areas a on a.id=d.area_id join public.pricing_regions r on r.id=a.region_id
 where d.id=(h.quote->>'address_id')::uuid and d.user_id=actor and d.active and a.active and r.active and r.id=(h.quote->>'region_id')::uuid for share of d,a,r;
 if not found then raise exception 'address_unavailable' using errcode='22023';end if;
 insert into public.customer_orders(customer_id,hold_id,payment_method,currency_code,region_id,quote,address_snapshot,total_yer,total_display)
 values(actor,h.id,method,h.quote->>'currency',(h.quote->>'region_id')::uuid,h.quote,addr,(h.quote->>'total_yer')::numeric,(h.quote->>'total_display')::numeric) returning id into order_key;
 for item in select value from jsonb_array_elements(h.quote->'lines') loop
  v:=(item->>'variant_id')::uuid;
  if (select coalesce(sum(a.quantity),0) from overback_private.checkout_allocations a join public.inventory_lots l on l.id=a.lot_id where a.hold_id=h.id and l.variant_id=v)<>(item->>'quantity')::integer then raise exception 'allocation_mismatch' using errcode='22023';end if;
  select p.name_ar as product_name,w.name_ar as variant_name,w.sku into product from public.catalog_variants w join public.catalog_products p on p.id=w.product_id join public.catalog_categories c on c.id=p.category_id where w.id=v and w.active and p.active and c.active;
  if not found then raise exception 'offer_unavailable' using errcode='22023';end if;
  insert into public.customer_order_lines(order_id,variant_id,product_name,variant_name,sku,quantity,unit_yer,unit_display)
  values(order_key,v,product.product_name,product.variant_name,product.sku,(item->>'quantity')::integer,(item->>'unit_yer')::numeric,(item->>'unit_display')::numeric);
 end loop;
 if h.expires_at<=clock_timestamp() then raise exception 'hold_unavailable' using errcode='22023';end if;
 update overback_private.checkout_holds set converted_at=clock_timestamp() where id=h.id;
 if p_destination is not null then
  insert into public.order_transfers(order_id,destination_id,destination_snapshot,currency_code,expected_amount,proof_due_at)
  values(order_key,destination.id,jsonb_build_object('kind',destination.kind,'provider',destination.provider,'beneficiary',destination.beneficiary,'account_number',destination.account_number,'instructions',destination.instructions,'currency_code',destination.currency_code),h.quote->>'currency',(h.quote->>'total_display')::numeric,clock_timestamp()+interval '24 hours');
 end if;
 insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(order_key,actor,null,'pending_confirmation',case when p_destination is null then 'customer_cod_order' else 'customer_transfer_order' end);
 return order_key;
end $fn$;

create or replace function overback_private.review_transfer(p_order uuid,p_action text,p_reference text,p_amount text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare t public.order_transfers%rowtype;o public.customer_orders%rowtype;ref text:=upper(btrim(p_reference));note text:=btrim(p_note);amount numeric;
begin
 if not overback_private.payment_manager() then raise exception 'payment_access_denied' using errcode='42501';end if;
 if p_action is null or p_action not in ('verify','reject') or note is null or char_length(note) not between 3 and 500 then raise exception 'invalid_review' using errcode='22023';end if;
 -- Common accounting lock before any order, transfer or destination row locks.
 perform pg_advisory_xact_lock(994116);
 if p_action='verify' then perform overback_private.require_commercial_accounting();end if;
 select * into o from public.customer_orders where id=p_order and payment_method='manual_transfer' for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 select * into strict t from public.order_transfers where order_id=o.id for update;
 if p_action='verify' then
  if ref is null or ref !~ '^[A-Z0-9][A-Z0-9._/-]{0,119}$' or p_amount is null or p_amount !~ '^[0-9]{1,24}(\.[0-9]{1,2})?$' then raise exception 'invalid_payment_record' using errcode='22023';end if;
  amount:=p_amount::numeric;
  if t.status='verified' and t.verified_reference=ref and t.verified_amount=amount then return 'verified';end if;
  if o.status<>'pending_confirmation' or t.status<>'submitted' or amount<>t.expected_amount or o.currency_code<>t.currency_code then raise exception 'payment_mismatch' using errcode='22023';end if;
  update public.order_transfers set status='verified',verified_reference=ref,verified_amount=amount,reviewed_by=auth.uid(),reviewed_at=clock_timestamp(),review_note=note where order_id=o.id;
  -- Actual order confirmation remains a separate authorized sales operation.
  return 'verified';
 else
  if t.status='rejected' then return 'rejected';end if;
  if o.status<>'pending_confirmation' or t.status not in ('awaiting_proof','submitted') then raise exception 'invalid_transfer_state' using errcode='22023';end if;
  -- Do not reject a not-yet-submitted receipt during its upload window.
  if t.status='awaiting_proof' and (t.proof_due_at>clock_timestamp() or exists(select 1 from storage.objects s where s.bucket_id='payment-receipts' and s.name=o.id::text||'/receipt')) then raise exception 'proof_window_open' using errcode='22023';end if;
  update public.order_transfers set status='rejected',reviewed_by=auth.uid(),reviewed_at=clock_timestamp(),review_note=note where order_id=o.id;
  update public.customer_orders set status='cancelled',updated_at=clock_timestamp() where id=o.id;
  update overback_private.checkout_holds set released_at=coalesce(released_at,clock_timestamp()) where id=o.hold_id;
  insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(o.id,auth.uid(),o.status,'cancelled','transfer_rejected_no_funds');
  return 'rejected';
 end if;
end $fn$;

create or replace function overback_private.dispatch_order(p_order uuid)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype; h overback_private.checkout_holds%rowtype;
 assignment_row public.delivery_assignments%rowtype; issue overback_private.order_stock_issues%rowtype;
 bal public.inventory_balances%rowtype; item record; batch record;
 v uuid; cumulative bigint; previous_cost numeric; cumulative_cost numeric; part_cost numeric;
begin
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'dispatch_requires_read_committed' using errcode='25000';end if;
 perform overback_private.require_commercial_accounting();
 select * into o from public.customer_orders where id=p_order for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 select * into issue from overback_private.order_stock_issues where order_id=o.id;
 if found then
  if o.status='out_for_delivery' and issue.returned_at is null then return o.status;end if;
  raise exception 'order_already_issued' using errcode='22023';
 end if;
 if o.status<>'ready_for_dispatch' then raise exception 'invalid_order_state' using errcode='22023';end if;
 if o.payment_method='manual_transfer' and not exists(select 1 from public.order_transfers t where t.order_id=o.id and t.status='verified') then raise exception 'payment_not_verified' using errcode='22023';end if;
 select * into assignment_row from public.delivery_assignments where order_id=o.id;
 if not found then raise exception 'courier_required' using errcode='22023';end if;
 perform 1 from public.staff_memberships m join auth.users u on u.id=m.user_id where m.user_id=assignment_row.courier_id and m.role='courier' and m.active and u.email_confirmed_at is not null and not u.is_anonymous and (u.banned_until is null or u.banned_until<=now()) for share of m,u;
 if not found then raise exception 'courier_unavailable' using errcode='22023';end if;
 select * into h from overback_private.checkout_holds where id=o.hold_id for update;
 if not found or h.converted_at is null or h.released_at is not null or h.user_id<>o.customer_id then raise exception 'allocation_unavailable' using errcode='22023';end if;
 -- Match the immutable order lines exactly, including unexpected extra allocations.
 if not exists(select 1 from public.customer_order_lines where order_id=o.id) or exists(
  select 1 from (select l.variant_id,sum(a.quantity) as qty from overback_private.checkout_allocations a join public.inventory_lots l on l.id=a.lot_id where a.hold_id=h.id group by l.variant_id) allocated
  full join (select variant_id,quantity from public.customer_order_lines where order_id=o.id) lines on lines.variant_id=allocated.variant_id
  where allocated.qty is distinct from lines.quantity::bigint
 ) then raise exception 'allocation_mismatch' using errcode='22023';end if;
 -- Match existing reservation/receipt/stocktake lock order: all balance rows first, sorted by variant.
 for v in select variant_id from public.customer_order_lines where order_id=o.id order by variant_id loop
  update public.inventory_balances set quantity=quantity where variant_id=v;
  if not found then raise exception 'stock_unavailable' using errcode='22023';end if;
 end loop;
 for batch in select l.id,l.quantity,l.expires_on,a.quantity as allocated from overback_private.checkout_allocations a join public.inventory_lots l on l.id=a.lot_id where a.hold_id=h.id order by l.variant_id,l.id for update of l loop
  if batch.quantity<batch.allocated or batch.quantity<overback_private.held_quantity(batch.id) or batch.expires_on<(clock_timestamp() at time zone 'Asia/Aden')::date then raise exception 'stock_unavailable' using errcode='22023';end if;
 end loop;
 insert into overback_private.order_stock_issues(order_id,courier_id,issued_by) values(o.id,assignment_row.courier_id,auth.uid()) returning * into issue;
 -- Consume just this hold before reducing the lot. Existing lot trigger protects all other holds.
 -- The issue ledger distinguishes a consumed hold from a cancelled hold.
 update overback_private.checkout_holds set released_at=clock_timestamp() where id=h.id;
 for item in select variant_id,quantity from public.customer_order_lines where order_id=o.id order by variant_id loop
  select * into strict bal from public.inventory_balances where variant_id=item.variant_id for update;
  if bal.quantity<item.quantity or bal.quantity<>(select coalesce(sum(quantity),0) from public.inventory_lots where variant_id=item.variant_id) then raise exception 'invalid_stock_balance' using errcode='22023';end if;
  cumulative:=0;previous_cost:=0;
  -- Physical lots were allocated FEFO. Use current moving-average cost, not the acquisition price of a lot.
  -- Cumulative rounding ensures sum of per-lot snapshots equals the per-variant cost exactly.
  for batch in select l.id,a.quantity from overback_private.checkout_allocations a join public.inventory_lots l on l.id=a.lot_id where a.hold_id=h.id and l.variant_id=item.variant_id order by l.expires_on nulls last,l.received_at,l.id loop
   cumulative:=cumulative+batch.quantity;
   cumulative_cost:=case when cumulative=bal.quantity then bal.stock_value_yer else round(cumulative*bal.stock_value_yer/bal.quantity,6) end;
   part_cost:=cumulative_cost-previous_cost;
   insert into overback_private.order_stock_issue_lines(order_id,lot_id,variant_id,quantity,cost_yer) values(o.id,batch.id,item.variant_id,batch.quantity,part_cost);
   update public.inventory_lots set quantity=quantity-batch.quantity where id=batch.id;
   insert into public.inventory_movements(variant_id,lot_id,kind,quantity_delta,value_delta_yer,reason,actor_id,request_id)
    values(item.variant_id,batch.id,'order_issue',-batch.quantity,-part_cost,'تسليم طلب للمندوب',auth.uid(),issue.issue_request_id);
   previous_cost:=cumulative_cost;
  end loop;
  if cumulative<>item.quantity then raise exception 'allocation_mismatch' using errcode='22023';end if;
  update public.inventory_balances set quantity=quantity-item.quantity,stock_value_yer=stock_value_yer-previous_cost,updated_at=clock_timestamp() where variant_id=item.variant_id;
 end loop;
 update public.customer_orders set status='out_for_delivery',updated_at=clock_timestamp() where id=o.id;
 insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(o.id,auth.uid(),o.status,'out_for_delivery','stock_dispatched');
 return 'out_for_delivery';
end $fn$;

create or replace function overback_private.return_dispatched_order(p_order uuid,p_reason text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype; issue overback_private.order_stock_issues%rowtype;
 item record; v uuid; why text:=btrim(p_reason);
begin
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'dispatch_requires_read_committed' using errcode='25000';end if;
 if why is null or char_length(why) not between 3 and 500 then raise exception 'invalid_return_reason' using errcode='22023';end if;
 perform overback_private.require_commercial_accounting();
 select * into o from public.customer_orders where id=p_order for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 select * into issue from overback_private.order_stock_issues where order_id=o.id for update;
 if not found then raise exception 'issue_unavailable' using errcode='22023';end if;
 if issue.returned_at is not null then
  if o.status='returned_to_warehouse' and issue.return_reason=why then return o.status;end if;
  raise exception 'return_conflict' using errcode='22023';
 end if;
 if o.status<>'delivery_failed' then raise exception 'invalid_order_state' using errcode='22023';end if;
 for v in select distinct variant_id from overback_private.order_stock_issue_lines where order_id=o.id order by 1 loop
  update public.inventory_balances set quantity=quantity where variant_id=v;
  if not found then raise exception 'stock_unavailable' using errcode='22023';end if;
 end loop;
 update overback_private.order_stock_issues set return_request_id=gen_random_uuid(),returned_by=auth.uid(),returned_at=clock_timestamp(),return_reason=why where order_id=o.id returning * into issue;
 for item in select * from overback_private.order_stock_issue_lines where order_id=o.id order by variant_id,lot_id loop
  -- Retain original lot/expiry and restore exactly the historical issued cost.
  update public.inventory_lots set quantity=quantity+item.quantity where id=item.lot_id and variant_id=item.variant_id;
  if not found then raise exception 'lot_unavailable' using errcode='22023';end if;
  update public.inventory_balances set quantity=quantity+item.quantity,stock_value_yer=stock_value_yer+item.cost_yer,updated_at=clock_timestamp() where variant_id=item.variant_id;
  insert into public.inventory_movements(variant_id,lot_id,kind,quantity_delta,value_delta_yer,reason,actor_id,request_id)
   values(item.variant_id,item.lot_id,'order_return',item.quantity,item.cost_yer,why,auth.uid(),issue.return_request_id);
 end loop;
 update public.customer_orders set status='returned_to_warehouse',updated_at=clock_timestamp() where id=o.id;
 insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(o.id,auth.uid(),o.status,'returned_to_warehouse','stock_physically_returned');
 return 'returned_to_warehouse';
end $fn$;

create or replace function overback_private.record_delivery(p_order uuid,p_outcome text,p_amount text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype;i overback_private.order_stock_issues%rowtype;
 prior overback_private.delivery_outcomes%rowtype; why text:=btrim(p_note); amount numeric;
begin
 if not overback_private.courier_access() then raise exception 'courier_access_denied' using errcode='42501';end if;
 if p_outcome is null or p_outcome not in ('delivered','delivery_failed') or why is null or char_length(why) not between 3 and 500 or p_amount is null or p_amount !~ '^[0-9]{1,24}(\.[0-9]{1,2})?$' then raise exception 'invalid_delivery' using errcode='22023';end if;
 amount:=p_amount::numeric;
 perform overback_private.require_commercial_accounting();
 select * into o from public.customer_orders where id=p_order for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 select * into i from overback_private.order_stock_issues where order_id=o.id and courier_id=auth.uid();
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 if amount<>(case when p_outcome='delivered' and o.payment_method='cash_on_delivery' then o.total_display else 0 end) then raise exception 'collection_mismatch' using errcode='22023';end if;
 select * into prior from overback_private.delivery_outcomes where order_id=o.id;
 if found then
  if prior.outcome=p_outcome and prior.note=why and prior.courier_id=auth.uid() then return prior.outcome;end if;
  raise exception 'delivery_conflict' using errcode='22023';
 end if;
 if o.status<>'out_for_delivery' or i.returned_at is not null then raise exception 'invalid_order_state' using errcode='22023';end if;
 if o.payment_method='manual_transfer' and not exists(select 1 from public.order_transfers t where t.order_id=o.id and t.status='verified') then raise exception 'payment_not_verified' using errcode='22023';end if;
 insert into overback_private.delivery_outcomes(order_id,courier_id,outcome,note) values(o.id,auth.uid(),p_outcome,why);
 if p_outcome='delivered' and o.payment_method='cash_on_delivery' then
  insert into overback_private.courier_collections(order_id,courier_id,currency_code,amount,amount_yer) values(o.id,auth.uid(),o.currency_code,amount,case when exists(select 1 from overback_private.accounting_cutover) then (select v.total_value from overback_private.delivery_accounting_values(o.id) v) else o.total_yer end);
 end if;
 update public.customer_orders set status=p_outcome,updated_at=clock_timestamp() where id=o.id;
 insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(o.id,auth.uid(),o.status,p_outcome,'courier_outcome');
 return p_outcome;
end $fn$;

create or replace function overback_private.owner_change_finance_account_state(p_request uuid,p_account uuid,p_state text,p_note text)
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
 if p_state='closed' and exists(select 1 from overback_private.accounting_cutover)
 and not exists(select 1 from overback_private.finance_account_events where request_id=p_request)
 and exists(select 1 from overback_private.finance_subaccounts s join public.currencies c on c.code=s.currency_code and c.enabled where s.id=p_account and s.kind='cash' and overback_private.finance_account_state(s.id)='active' and not exists(select 1 from overback_private.finance_subaccounts t where t.id<>s.id and t.kind='cash' and t.currency_code=s.currency_code and overback_private.finance_account_state(t.id)='active'))
 then raise exception 'last_active_cash_account' using errcode='22023';end if;
 return overback_private.change_finance_account_state(p_request,p_account,p_state,p_note);
end $fn$;

-- Global lock order: 994116 then 994115, before destination/configuration row locks.
create or replace function overback_private.lock_finance_destination_edit()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin perform pg_advisory_xact_lock(994116);perform pg_advisory_xact_lock(994115);return null;end $fn$;
create function overback_private.lock_accounting_config()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin perform pg_advisory_xact_lock(994116);return null;end $fn$;
revoke all on function overback_private.lock_accounting_config() from public,anon,authenticated;
create trigger accounting_currency_lock before update on public.currencies for each statement execute function overback_private.lock_accounting_config();
create trigger accounting_supplier_lock before insert or update on public.inventory_suppliers for each statement execute function overback_private.lock_accounting_config();

create function overback_private.guard_active_destination_accounting()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if new.active and exists(select 1 from overback_private.accounting_cutover) and not exists(
 select 1 from overback_private.finance_destination_links l join overback_private.finance_subaccounts s on s.id=l.subaccount_id
 where l.destination_id=new.id and s.kind=new.kind and s.currency_code=new.currency_code and overback_private.finance_account_state(s.id)='active')
 then raise exception 'active_destination_requires_account' using errcode='22023';end if;
 return new;
end $fn$;
revoke all on function overback_private.guard_active_destination_accounting() from public,anon,authenticated;
create trigger active_destination_accounting_guard before insert or update on public.payment_destinations for each row execute function overback_private.guard_active_destination_accounting();

-- Changing enabled currencies needs a separate qualified currency onboarding/retirement workflow.
create function overback_private.guard_currency_accounting()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if new.enabled is distinct from old.enabled and exists(select 1 from overback_private.accounting_cutover) then raise exception 'currency_change_requires_review' using errcode='22023';end if;
 return new;
end $fn$;
revoke all on function overback_private.guard_currency_accounting() from public,anon,authenticated;
create trigger accounting_currency_guard before update of enabled on public.currencies for each row execute function overback_private.guard_currency_accounting();

-- Read-only preflight. Recompute under locks in the activation transaction; never trust UI flags.
create function overback_private.accounting_readiness()
returns jsonb language plpgsql stable security invoker set search_path='' as $fn$
declare p uuid; j uuid; snap jsonb; reasons text[]:='{}'; already boolean;
begin
 select exists(select 1 from overback_private.accounting_cutover) into already;
 select op.proposal_id,op.journal_id,o.inventory_snapshot into p,j,snap from overback_private.opening_postings op join overback_private.opening_proposals o on o.id=op.proposal_id;
 if already then return jsonb_build_object('enabled',true,'ready',false,'opening_proposal_id',p,'blockers','[]'::jsonb);end if;
 if p is null then reasons:=array_append(reasons,'opening_not_posted');
 else
  if snap is distinct from overback_private.opening_stock_snapshot() then reasons:=array_append(reasons,'inventory_snapshot_changed');end if;
  if not exists(select 1 from overback_private.ledger_journals where id=j and source_type='opening_balance' and source_id=p and reversal_of is null) or exists(select 1 from overback_private.ledger_journals where reversal_of=j) then reasons:=array_append(reasons,'opening_journal_invalid');end if;
  if exists(select 1 from overback_private.ledger_journals x where x.id<>j and x.reversal_of is null and not exists(select 1 from overback_private.ledger_journals r where r.reversal_of=x.id)) then reasons:=array_append(reasons,'unexpected_journal_activity');end if;
  if exists(select 1 from overback_private.finance_subledger_lines s where s.journal_id=j and overback_private.finance_account_state(s.subaccount_id)<>'active') then reasons:=array_append(reasons,'opening_account_not_active');end if;
 end if;
 if exists(select 1 from public.customer_orders where status<>'cancelled') or exists(select 1 from public.order_transfers where status='verified') or exists(select 1 from overback_private.order_stock_issues) or exists(select 1 from overback_private.courier_collections) then reasons:=array_append(reasons,'commercial_history_requires_reconciliation');end if;
 if exists(select 1 from overback_private.checkout_holds where released_at is null and converted_at is null and expires_at>statement_timestamp()) then reasons:=array_append(reasons,'active_checkout_holds');end if;
 if exists(select 1 from public.payment_destinations d where d.active and not exists(select 1 from overback_private.finance_destination_links l join overback_private.finance_subaccounts a on a.id=l.subaccount_id where l.destination_id=d.id and a.kind=d.kind and a.currency_code=d.currency_code and overback_private.finance_account_state(a.id)='active')) then reasons:=array_append(reasons,'unmapped_active_destination');end if;
 if exists(select 1 from public.currencies c where c.enabled and not exists(select 1 from overback_private.finance_subaccounts a where a.kind='cash' and a.currency_code=c.code and overback_private.finance_account_state(a.id)='active')) then reasons:=array_append(reasons,'missing_active_cash_currency');end if;
 if exists(select 1 from public.inventory_suppliers s where s.active and not exists(select 1 from overback_private.finance_subaccounts a where a.supplier_id=s.id and a.kind='supplier' and a.currency_code='YER' and overback_private.finance_account_state(a.id)='active')) then reasons:=array_append(reasons,'missing_active_supplier_account');end if;
 if (select coalesce(sum(stock_value_yer),0) from public.inventory_balances)<>(select coalesce(sum(debit_yer-credit_yer),0) from overback_private.ledger_lines where account_code='1200') then reasons:=array_append(reasons,'inventory_control_mismatch');end if;
 if exists(select 1 from overback_private.ledger_accounts a where a.code in ('1100','1110','2100') and
 (select coalesce(sum(l.debit_yer-l.credit_yer),0) from overback_private.ledger_lines l where l.account_code=a.code) <>
 (select coalesce(sum(l.debit_yer-l.credit_yer),0) from overback_private.finance_subledger_lines s join overback_private.ledger_lines l using(journal_id,line_no) where l.account_code=a.code))
 then reasons:=array_append(reasons,'finance_control_mismatch');end if;
 if (select coalesce(sum(debit_yer-credit_yer),0) from overback_private.ledger_lines)<>0 then reasons:=array_append(reasons,'ledger_unbalanced');end if;
 return jsonb_build_object('enabled',false,'ready',cardinality(reasons)=0,'opening_proposal_id',p,'blockers',to_jsonb(reasons));
end $fn$;
revoke all on function overback_private.accounting_readiness() from public,anon,authenticated;
create function overback_private.read_accounting_readiness()
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin if not overback_private.payment_manager() then raise exception 'finance_access_denied' using errcode='42501';end if;return overback_private.accounting_readiness();end $fn$;
revoke all on function overback_private.read_accounting_readiness() from public,anon,authenticated;
grant execute on function overback_private.read_accounting_readiness() to authenticated;
create function public.overback_accounting_readiness()
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.read_accounting_readiness() $fn$;
revoke all on function public.overback_accounting_readiness() from public,anon,authenticated;
grant execute on function public.overback_accounting_readiness() to authenticated;

create function overback_private.enable_accounting(p_proposal uuid)
returns boolean language plpgsql volatile security invoker set search_path='' as $fn$
declare current_row overback_private.accounting_cutover%rowtype; ready jsonb;
begin
 if not overback_private.payment_manager() or not exists(select 1 from public.staff_memberships where user_id=auth.uid() and active and role='owner') then raise exception 'owner_required' using errcode='42501';end if;
 if p_proposal is null then raise exception 'opening_proposal_required' using errcode='22023';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'accounting_requires_read_committed' using errcode='25000';end if;
 perform pg_advisory_xact_lock(994116);
 perform pg_advisory_xact_lock(994115);
 select * into current_row from overback_private.accounting_cutover;
 if found then
  if current_row.opening_proposal_id<>p_proposal then raise exception 'cutover_conflict' using errcode='22023';end if;
  return true;
 end if;
 lock table public.inventory_balances,public.inventory_lots in share mode;
 ready:=overback_private.accounting_readiness();
 if ready->>'ready'<>'true' or ready->>'opening_proposal_id' is distinct from p_proposal::text then raise exception 'accounting_not_ready' using errcode='22023';end if;
 insert into overback_private.accounting_cutover(opening_proposal_id,enabled_by) values(p_proposal,auth.uid());
 return true;
end $fn$;
revoke all on function overback_private.enable_accounting(uuid) from public,anon,authenticated;



-- Source: supabase/proposals/stage-11d2b-owner-cutover.sql (blob d9d98c30b93c4cca7ea1ec9d1fdba4d077a5f6d8)
-- 11D2B: expose only the qualified owner activation; database checks remain authoritative.
create function overback_private.owner_enable_accounting(p_proposal uuid)
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
begin
 if not overback_private.payment_manager() or not exists(select 1 from public.staff_memberships where user_id=auth.uid() and active and role='owner') then raise exception 'owner_required' using errcode='42501';end if;
 return overback_private.enable_accounting(p_proposal);
end $fn$;
revoke all on function overback_private.owner_enable_accounting(uuid) from public,anon,authenticated;
grant execute on function overback_private.owner_enable_accounting(uuid) to authenticated;
create function public.overback_enable_accounting(p_proposal uuid)
returns boolean language sql volatile security invoker set search_path='' as $fn$ select overback_private.owner_enable_accounting(p_proposal) $fn$;
revoke all on function public.overback_enable_accounting(uuid) from public,anon,authenticated;
grant execute on function public.overback_enable_accounting(uuid) to authenticated;


-- Schema installation is not activation or opening.
do $guard$ begin
 if exists(select 1 from overback_private.accounting_cutover) or exists(select 1 from overback_private.opening_postings) or exists(select 1 from overback_private.finance_subaccounts) or exists(select 1 from overback_private.ledger_journals) then raise exception 'accounting_install_created_financial_data';end if;
end $guard$;
