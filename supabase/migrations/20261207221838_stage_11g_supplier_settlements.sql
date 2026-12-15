-- Record confirmed actual supplier payments only; no payment network integration.
create table overback_private.supplier_settlements(
 id uuid primary key,supplier_account_id uuid not null references overback_private.finance_subaccounts(id) on delete restrict,
 funding_account_id uuid not null references overback_private.finance_subaccounts(id) on delete restrict,
 amount_yer numeric(26,6) not null check(amount_yer>0 and amount_yer=round(amount_yer,2)),
 reference text not null check(char_length(btrim(reference)) between 1 and 120),
 note text not null check(char_length(btrim(note)) between 3 and 500),
 journal_id uuid not null unique references overback_private.ledger_journals(id) on delete restrict,
 actor_id uuid not null,created_at timestamptz not null default clock_timestamp(),
 unique(funding_account_id,reference),check(supplier_account_id<>funding_account_id)
);
alter table overback_private.supplier_settlements enable row level security;
revoke all on overback_private.supplier_settlements from public,anon,authenticated;
create index supplier_settlement_account_idx on overback_private.supplier_settlements(supplier_account_id,created_at desc,id);
create trigger supplier_settlements_immutable before update or delete on overback_private.supplier_settlements for each row execute function overback_private.ledger_immutable();

create function overback_private.post_supplier_settlement(p_id uuid,p_supplier uuid,p_funding uuid,p_amount text,p_reference text,p_note text)
returns uuid language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); prior overback_private.supplier_settlements%rowtype;
 supplier overback_private.finance_subaccounts%rowtype; funding overback_private.finance_subaccounts%rowtype;
 amount numeric; debt record; available record; jid uuid; ref text:=upper(btrim(p_reference));
begin
 if not overback_private.payment_manager() or not exists(select 1 from public.staff_memberships where user_id=actor and active and role='owner') then raise exception 'supplier_settlement_denied' using errcode='42501';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'settlement_requires_read_committed' using errcode='25000';end if;
 if p_id is null or p_supplier is null or p_funding is null or p_supplier=p_funding or coalesce(p_amount,'') !~ '^[0-9]{1,20}(\.[0-9]{1,2})?$' or coalesce(char_length(ref),0) not between 1 and 120 or coalesce(char_length(btrim(p_note)),0) not between 3 and 500 then raise exception 'invalid_supplier_settlement' using errcode='22023';end if;
 amount:=p_amount::numeric;
 if amount<=0 then raise exception 'invalid_supplier_settlement' using errcode='22023';end if;
 perform pg_advisory_xact_lock(994116);
 select * into prior from overback_private.supplier_settlements where id=p_id;
 if found then
  if prior.actor_id<>actor or prior.supplier_account_id<>p_supplier or prior.funding_account_id<>p_funding or prior.amount_yer<>amount or prior.reference<>ref or prior.note<>btrim(p_note) then raise exception 'supplier_settlement_conflict' using errcode='22023';end if;
  return p_id;
 end if;
 if not exists(select 1 from overback_private.accounting_cutover) then raise exception 'accounting_not_enabled' using errcode='22023';end if;
 select * into supplier from overback_private.finance_subaccounts where id=p_supplier;
 if not found or supplier.kind<>'supplier' or supplier.currency_code<>'YER' or overback_private.finance_account_state(supplier.id)<>'active' then raise exception 'supplier_account_unavailable' using errcode='22023';end if;
 select * into funding from overback_private.finance_subaccounts where id=p_funding;
 if not found or funding.kind not in ('cash','bank','wallet') or funding.currency_code<>'YER' or overback_private.finance_account_state(funding.id)<>'active' then raise exception 'funding_account_unavailable' using errcode='22023';end if;
 select * into strict debt from overback_private.finance_account_balance(supplier.id);
 select * into strict available from overback_private.finance_account_balance(funding.id);
 if debt.original_balance>-amount or debt.balance_yer>-amount then raise exception 'settlement_exceeds_payable' using errcode='22023';end if;
 if available.original_balance<amount or available.balance_yer<amount then raise exception 'settlement_insufficient_funds' using errcode='22023';end if;
 if exists(select 1 from overback_private.supplier_settlements where funding_account_id=funding.id and reference=ref) then raise exception 'supplier_payment_reference_used' using errcode='23505';end if;
 jid:=overback_private.post_journal('supplier_settlement',p_id,'سداد مؤكد من ذمة المورد',actor,jsonb_build_array(
 jsonb_build_object('account','2100','debit',amount,'credit',0),
 jsonb_build_object('account',funding.control_code,'debit',0,'credit',amount)));
 insert into overback_private.finance_subledger_lines(journal_id,line_no,subaccount_id,currency_code,original_amount,rate_id,yer_per_unit,amount_yer)
 values(jid,1,supplier.id,'YER',amount,null,1,amount),(jid,2,funding.id,'YER',amount,null,1,amount);
 insert into overback_private.supplier_settlements(id,supplier_account_id,funding_account_id,amount_yer,reference,note,journal_id,actor_id)
 values(p_id,supplier.id,funding.id,amount,ref,btrim(p_note),jid,actor);
 return p_id;
end $fn$;
create function public.overback_post_supplier_settlement(p_id uuid,p_supplier uuid,p_funding uuid,p_amount text,p_reference text,p_note text)
returns uuid language sql security invoker set search_path='' as $fn$ select overback_private.post_supplier_settlement(p_id,p_supplier,p_funding,p_amount,p_reference,p_note) $fn$;

-- Defense in depth: require both subledger entries, exact amount and matching event at commit.
create function overback_private.assert_supplier_settlement()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare sid uuid;
begin
 if tg_table_name='ledger_journals' then
  if new.source_type<>'supplier_settlement' then return null;end if;
  sid:=new.source_id;
 else sid:=new.id;end if;
 if not exists(select 1 from overback_private.supplier_settlements s
 join overback_private.ledger_journals j on j.id=s.journal_id and j.source_type='supplier_settlement' and j.source_id=s.id and j.reversal_of is null
 join overback_private.finance_subaccounts a on a.id=s.supplier_account_id and a.kind='supplier' and a.currency_code='YER'
 join overback_private.finance_subaccounts f on f.id=s.funding_account_id and f.kind in ('cash','bank','wallet') and f.currency_code='YER'
 join overback_private.ledger_lines l1 on l1.journal_id=j.id and l1.line_no=1 and l1.account_code='2100' and l1.debit_yer=s.amount_yer and l1.credit_yer=0
 join overback_private.ledger_lines l2 on l2.journal_id=j.id and l2.line_no=2 and l2.account_code=f.control_code and l2.credit_yer=s.amount_yer and l2.debit_yer=0
 join overback_private.finance_subledger_lines sl1 on sl1.journal_id=j.id and sl1.line_no=1 and sl1.subaccount_id=a.id and sl1.amount_yer=s.amount_yer and sl1.original_amount=s.amount_yer
 join overback_private.finance_subledger_lines sl2 on sl2.journal_id=j.id and sl2.line_no=2 and sl2.subaccount_id=f.id and sl2.amount_yer=s.amount_yer and sl2.original_amount=s.amount_yer
 where s.id=sid and j.line_count=2 and j.total_yer=s.amount_yer and j.actor_id=s.actor_id)
 then raise exception 'supplier_settlement_accounting_incomplete' using errcode='23514';end if;
 return null;
end $fn$;
revoke all on function overback_private.assert_supplier_settlement() from public,anon,authenticated;
create constraint trigger supplier_settlement_row_complete after insert on overback_private.supplier_settlements deferrable initially deferred for each row execute function overback_private.assert_supplier_settlement();
create constraint trigger supplier_settlement_journal_complete after insert on overback_private.ledger_journals deferrable initially deferred for each row execute function overback_private.assert_supplier_settlement();

-- Filtered bounded supplier and funding selection, balances from authoritative subledger.
create function overback_private.supplier_finance_options(p_kind text,p_search text,p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.payment_manager() then raise exception 'finance_access_denied' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('supplier','funding') or p_search is null or char_length(p_search)>120 or p_page is null or p_page not between 0 and 10000 then raise exception 'invalid_finance_options' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.label,q.id) from (
 select a.id,a.label,a.kind,a.currency_code,overback_private.finance_account_state(a.id) as state,b.balance_yer::text
 from (select a.* from overback_private.finance_subaccounts a where a.currency_code='YER'
 and ((p_kind='supplier' and a.kind='supplier') or (p_kind='funding' and a.kind in ('cash','bank','wallet') and overback_private.finance_account_state(a.id)='active'))
 and (btrim(p_search)='' or strpos(lower(a.label),lower(btrim(p_search)))>0) order by a.label,a.id limit 51 offset p_page*50) a
 cross join lateral overback_private.finance_account_balance(a.id) b
 )q),'[]'::jsonb);
end $fn$;
create function public.overback_supplier_finance_options(p_kind text,p_search text default '',p_page integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.supplier_finance_options(p_kind,p_search,p_page) $fn$;
create function overback_private.supplier_statement(p_account uuid,p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare a overback_private.finance_subaccounts%rowtype; b record; rows jsonb;
begin
 if not overback_private.payment_manager() then raise exception 'finance_access_denied' using errcode='42501';end if;
 if p_account is null or p_page is null or p_page not between 0 and 10000 then raise exception 'invalid_statement' using errcode='22023';end if;
 select * into a from overback_private.finance_subaccounts where id=p_account and kind='supplier' and currency_code='YER';
 if not found then raise exception 'supplier_account_unavailable' using errcode='22023';end if;
 select * into strict b from overback_private.finance_account_balance(a.id);
 select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc,q.journal_id desc,q.line_no desc),'[]'::jsonb) into rows from (
 select j.id as journal_id,l.line_no,j.source_type,j.source_id,j.description,j.business_date,j.created_at,l.debit_yer::text,l.credit_yer::text,
 coalesce(t.reference,r.credit_reference,pr.supplier_reference) as reference
 from overback_private.finance_subledger_lines s join overback_private.ledger_lines l using(journal_id,line_no)
 join overback_private.ledger_journals j on j.id=l.journal_id
 left join overback_private.supplier_settlements t on j.source_type='supplier_settlement' and t.id=j.source_id
 left join overback_private.supplier_returns r on j.source_type='supplier_return' and r.id=j.source_id
 left join public.purchase_receipts pr on j.source_type='inventory_receipt' and pr.id=j.source_id
 where s.subaccount_id=a.id order by j.created_at desc,j.id desc,l.line_no desc limit 51 offset p_page*50
 )q;
 return jsonb_build_object('id',a.id,'label',a.label,'state',overback_private.finance_account_state(a.id),'balance_yer',b.balance_yer::text,'enabled',exists(select 1 from overback_private.accounting_cutover),'rows',rows);
end $fn$;
create function public.overback_supplier_statement(p_account uuid,p_page integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.supplier_statement(p_account,p_page) $fn$;
revoke all on function overback_private.post_supplier_settlement(uuid,uuid,uuid,text,text,text),public.overback_post_supplier_settlement(uuid,uuid,uuid,text,text,text),overback_private.supplier_finance_options(text,text,integer),public.overback_supplier_finance_options(text,text,integer),overback_private.supplier_statement(uuid,integer),public.overback_supplier_statement(uuid,integer) from public,anon,authenticated;
grant execute on function overback_private.post_supplier_settlement(uuid,uuid,uuid,text,text,text),public.overback_post_supplier_settlement(uuid,uuid,uuid,text,text,text),overback_private.supplier_finance_options(text,text,integer),public.overback_supplier_finance_options(text,text,integer),overback_private.supplier_statement(uuid,integer),public.overback_supplier_statement(uuid,integer) to authenticated;
