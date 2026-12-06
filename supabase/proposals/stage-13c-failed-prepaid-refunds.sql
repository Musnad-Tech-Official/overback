-- Failed prepaid delivery: after verified funds and actual warehouse return,
-- discharge the advance, never reverse sales revenue or restore stock again.
create table overback_private.failed_prepaid_refunds(
 order_id uuid primary key references public.customer_orders(id),
 account_id uuid not null references overback_private.finance_subaccounts(id),
 actor_id uuid not null,reference text not null check(char_length(reference) between 3 and 120),
 note text not null check(char_length(note) between 3 and 500),
 journal_id uuid not null unique references overback_private.ledger_journals(id),
 created_at timestamptz not null default clock_timestamp()
);
create unique index failed_prepaid_refund_reference on overback_private.failed_prepaid_refunds(account_id,lower(reference));
alter table overback_private.failed_prepaid_refunds enable row level security;
revoke all on overback_private.failed_prepaid_refunds from public,anon,authenticated;
create trigger failed_prepaid_refund_immutable before update or delete on overback_private.failed_prepaid_refunds for each row execute function overback_private.ledger_immutable();

create or replace function overback_private.refund_customer_return(p_id uuid,p_account uuid,p_reference text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare r overback_private.customer_returns%rowtype;x overback_private.return_refunds%rowtype;a overback_private.finance_subaccounts%rowtype;
 o public.customer_orders%rowtype;bal record;ref text:=btrim(p_reference);why text:=btrim(p_note);jid uuid;source_account uuid;
begin
 if not overback_private.payment_manager() then raise exception 'return_refund_denied' using errcode='42501';end if;
 if p_account is null or ref is null or char_length(ref) not between 3 and 120 or why is null or char_length(why) not between 3 and 500 then raise exception 'invalid_return_refund' using errcode='22023';end if;
 perform overback_private.require_commercial_accounting();
 select * into r from overback_private.customer_returns where id=p_id for update;
 if not found then raise exception 'return_unavailable' using errcode='22023';end if;
 select * into x from overback_private.return_refunds where return_id=p_id;
 if found then
  if x.account_id is distinct from p_account or x.reference is distinct from ref or x.note is distinct from why then raise exception 'return_refund_conflict' using errcode='22023';end if;
  return 'refunded';
 end if;
 if not exists(select 1 from overback_private.return_inspections where return_id=p_id) then raise exception 'return_not_received' using errcode='22023';end if;
 select * into strict o from public.customer_orders where id=r.order_id;
 -- Only refund funds already collected by the merchant, from the original account.
 if o.payment_method='cash_on_delivery' then
  select subaccount_id into source_account from overback_private.courier_settlement_postings where order_id=o.id;
 else
  select s.subaccount_id into source_account from overback_private.ledger_journals j join overback_private.finance_subledger_lines s on s.journal_id=j.id and s.line_no=1 where j.source_type='verified_transfer' and j.source_id=o.id and j.reversal_of is null;
 end if;
 if source_account is distinct from p_account then raise exception 'return_original_account_required' using errcode='22023';end if;
 select * into a from overback_private.finance_subaccounts where id=p_account;
 if not found or a.kind not in ('cash','bank','wallet') or a.currency_code<>r.currency_code or overback_private.finance_account_state(a.id)<>'active' then raise exception 'return_account_unavailable' using errcode='22023';end if;
 select * into strict bal from overback_private.finance_account_balance(a.id);
 if bal.original_balance<r.refund_amount or bal.balance_yer<r.refund_yer then raise exception 'return_insufficient_account_balance' using errcode='22023';end if;
 if exists(select 1 from overback_private.failed_prepaid_refunds where account_id=p_account and lower(reference)=lower(ref)) then raise exception 'refund_reference_already_used' using errcode='22023';end if;
 jid:=overback_private.post_journal('customer_refund',p_id,'تسجيل استرداد مدفوع للعميل',auth.uid(),jsonb_build_array(jsonb_build_object('account','2210','debit',r.refund_yer,'credit',0),jsonb_build_object('account',a.control_code,'debit',0,'credit',r.refund_yer)));
 insert into overback_private.finance_subledger_lines(journal_id,line_no,subaccount_id,currency_code,original_amount,rate_id,yer_per_unit,amount_yer)
 values(jid,2,a.id,r.currency_code,r.refund_amount,r.rate_id,r.rate,r.refund_yer);
 insert into overback_private.return_refunds(return_id,account_id,actor_id,reference,note,journal_id) values(p_id,a.id,auth.uid(),ref,why,jid);
 return 'refunded';
end $fn$;


create function overback_private.refund_failed_prepaid(p_order uuid,p_account uuid,p_reference text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype;t public.order_transfers%rowtype;x overback_private.failed_prepaid_refunds%rowtype;
 a overback_private.finance_subaccounts%rowtype;s overback_private.finance_subledger_lines%rowtype;
 bal record;ref text:=btrim(p_reference);why text:=btrim(p_note);jid uuid;advance uuid;
begin
 if not overback_private.payment_manager() then raise exception 'return_refund_denied' using errcode='42501';end if;
 if p_order is null or p_account is null or ref is null or char_length(ref) not between 3 and 120 or why is null or char_length(why) not between 3 and 500 then raise exception 'invalid_return_refund' using errcode='22023';end if;
 perform overback_private.require_commercial_accounting();
 select * into o from public.customer_orders where id=p_order for update;
 if not found then raise exception 'return_unavailable' using errcode='22023';end if;
 select * into x from overback_private.failed_prepaid_refunds where order_id=p_order;
 if found then
  if x.account_id is distinct from p_account or x.reference is distinct from ref or x.note is distinct from why then raise exception 'return_refund_conflict' using errcode='22023';end if;
  return 'refunded';
 end if;
 if o.payment_method<>'manual_transfer' or o.status<>'returned_to_warehouse'
 or not exists(select 1 from overback_private.delivery_outcomes where order_id=o.id and outcome='delivery_failed')
 or not exists(select 1 from overback_private.order_stock_issues where order_id=o.id and returned_at is not null)
 or exists(select 1 from overback_private.ledger_journals where source_type='order_delivery' and source_id=o.id)
 or exists(select 1 from overback_private.customer_returns where order_id=o.id)
 then raise exception 'failed_prepaid_return_required' using errcode='22023';end if;
 select * into t from public.order_transfers where order_id=o.id and status='verified';
 if not found or t.verified_amount is distinct from o.total_display or t.currency_code is distinct from o.currency_code then raise exception 'return_payment_not_verified' using errcode='22023';end if;
 select j.id into advance from overback_private.ledger_journals j where j.source_type='verified_transfer' and j.source_id=o.id and j.reversal_of is null
 and not exists(select 1 from overback_private.ledger_journals z where z.reversal_of=j.id);
 if not found then raise exception 'return_accounting_missing' using errcode='22023';end if;
 select * into s from overback_private.finance_subledger_lines where journal_id=advance and line_no=1;
 if not found or s.original_amount is distinct from t.verified_amount or s.currency_code is distinct from t.currency_code
 or not exists(select 1 from overback_private.ledger_lines where journal_id=advance and account_code='2200' and credit_yer=s.amount_yer)
 then raise exception 'return_accounting_missing' using errcode='22023';end if;
 if s.subaccount_id is distinct from p_account then raise exception 'return_original_account_required' using errcode='22023';end if;
 select * into a from overback_private.finance_subaccounts where id=p_account;
 if not found or a.kind not in ('bank','wallet') or a.currency_code<>s.currency_code or overback_private.finance_account_state(a.id)<>'active' then raise exception 'return_account_unavailable' using errcode='22023';end if;
 select * into strict bal from overback_private.finance_account_balance(a.id);
 if bal.original_balance<s.original_amount or bal.balance_yer<s.amount_yer then raise exception 'return_insufficient_account_balance' using errcode='22023';end if;
 if exists(select 1 from overback_private.return_refunds where account_id=p_account and lower(reference)=lower(ref))
 or exists(select 1 from overback_private.failed_prepaid_refunds where account_id=p_account and lower(reference)=lower(ref)) then raise exception 'refund_reference_already_used' using errcode='22023';end if;
 jid:=overback_private.post_journal('failed_prepaid_refund',p_order,'رد دفعة مقدمة بعد فشل التوصيل',auth.uid(),jsonb_build_array(
 jsonb_build_object('account','2200','debit',s.amount_yer,'credit',0),jsonb_build_object('account',a.control_code,'debit',0,'credit',s.amount_yer)));
 insert into overback_private.finance_subledger_lines(journal_id,line_no,subaccount_id,currency_code,original_amount,rate_id,yer_per_unit,amount_yer)
 values(jid,2,a.id,s.currency_code,s.original_amount,s.rate_id,s.yer_per_unit,s.amount_yer);
 insert into overback_private.failed_prepaid_refunds(order_id,account_id,actor_id,reference,note,journal_id) values(p_order,p_account,auth.uid(),ref,why,jid);
 return 'refunded';
end $fn$;
create function overback_private.failed_prepaid_queue(p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.payment_manager() then raise exception 'return_refund_denied' using errcode='42501';end if;
 if p_page is null or p_page not between 0 and 10000 then raise exception 'invalid_return_page' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc,q.order_id desc) from (
 select o.id order_id,o.currency_code,s.original_amount::text amount,s.subaccount_id account_id,a.label account_label,
 o.updated_at created_at,case when f.order_id is null then 'pending' else 'refunded' end status,f.reference
 from public.customer_orders o join public.order_transfers t on t.order_id=o.id and t.status='verified'
 join overback_private.order_stock_issues i on i.order_id=o.id and i.returned_at is not null
 join overback_private.delivery_outcomes d on d.order_id=o.id and d.outcome='delivery_failed'
 join overback_private.ledger_journals j on j.source_type='verified_transfer' and j.source_id=o.id and j.reversal_of is null
 join overback_private.finance_subledger_lines s on s.journal_id=j.id and s.line_no=1
 join overback_private.finance_subaccounts a on a.id=s.subaccount_id
 left join overback_private.failed_prepaid_refunds f on f.order_id=o.id
 where o.status='returned_to_warehouse' and o.payment_method='manual_transfer'
 and not exists(select 1 from overback_private.ledger_journals z where z.source_type='order_delivery' and z.source_id=o.id)
 order by o.updated_at desc,o.id desc limit 21 offset p_page*20
 )q),'[]'::jsonb);
end $fn$;
revoke all on function overback_private.refund_failed_prepaid(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function overback_private.refund_failed_prepaid(uuid,uuid,text,text) to authenticated;
create function public.overback_refund_failed_prepaid(p_order uuid,p_account uuid,p_reference text,p_note text) returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.refund_failed_prepaid(p_order,p_account,p_reference,p_note) $fn$;
revoke all on function public.overback_refund_failed_prepaid(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.overback_refund_failed_prepaid(uuid,uuid,text,text) to authenticated;
revoke all on function overback_private.failed_prepaid_queue(integer) from public,anon,authenticated;
grant execute on function overback_private.failed_prepaid_queue(integer) to authenticated;
create function public.overback_failed_prepaid_queue(p_page integer) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.failed_prepaid_queue(p_page) $fn$;
revoke all on function public.overback_failed_prepaid_queue(integer) from public,anon,authenticated;
grant execute on function public.overback_failed_prepaid_queue(integer) to authenticated;
