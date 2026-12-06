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
