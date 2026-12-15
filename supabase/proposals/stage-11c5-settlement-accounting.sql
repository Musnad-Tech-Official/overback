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
