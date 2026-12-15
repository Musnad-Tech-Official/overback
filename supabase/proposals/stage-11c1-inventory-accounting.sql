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
