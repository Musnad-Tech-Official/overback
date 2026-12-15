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
