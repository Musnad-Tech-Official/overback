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
