-- 13E: verified prepaid cancellation before physical dispatch.
-- A cancellation is separate from payout; no automatic transfer.
create table overback_private.prepaid_cancellations(
 order_id uuid primary key references public.customer_orders(id),
 actor_id uuid not null,note text not null check(char_length(note) between 3 and 500),
 created_at timestamptz not null default clock_timestamp()
);
alter table overback_private.prepaid_cancellations enable row level security;
revoke all on overback_private.prepaid_cancellations from public,anon,authenticated;
create trigger prepaid_cancellation_immutable before update or delete on overback_private.prepaid_cancellations for each row execute function overback_private.ledger_immutable();

create function overback_private.prepaid_refund_eligible(p_order uuid)
returns boolean language sql stable security invoker set search_path='' as $fn$
 select exists(select 1 from public.customer_orders o where o.id=p_order and o.payment_method='manual_transfer' and (
 (o.status='returned_to_warehouse' and exists(select 1 from overback_private.delivery_outcomes d where d.order_id=o.id and d.outcome='delivery_failed')
 and exists(select 1 from overback_private.order_stock_issues i where i.order_id=o.id and i.returned_at is not null))
 or (o.status='cancelled' and exists(select 1 from overback_private.prepaid_cancellations c where c.order_id=o.id)
 and not exists(select 1 from overback_private.order_stock_issues i where i.order_id=o.id)
 and exists(select 1 from overback_private.checkout_holds h where h.id=o.hold_id and h.released_at is not null))
 ))
$fn$;
revoke all on function overback_private.prepaid_refund_eligible(uuid) from public,anon,authenticated;

create function overback_private.cancel_verified_prepaid(p_order uuid,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype;c overback_private.prepaid_cancellations%rowtype;
 h overback_private.checkout_holds%rowtype;why text:=btrim(p_note);
begin
 if not overback_private.payment_manager() then raise exception 'return_refund_denied' using errcode='42501';end if;
 if p_order is null or why is null or char_length(why) not between 3 and 500 then raise exception 'invalid_prepaid_cancellation' using errcode='22023';end if;
 perform overback_private.require_commercial_accounting();
 select * into o from public.customer_orders where id=p_order for update;
 if not found then raise exception 'order_unavailable' using errcode='22023';end if;
 select * into c from overback_private.prepaid_cancellations where order_id=o.id;
 if found then
  if c.note is distinct from why or o.status<>'cancelled' then raise exception 'prepaid_cancellation_conflict' using errcode='22023';end if;
  return 'cancelled';
 end if;
 if o.payment_method<>'manual_transfer' or o.status not in ('pending_confirmation','confirmed','preparing','ready_for_dispatch')
 or exists(select 1 from overback_private.order_stock_issues where order_id=o.id)
 or exists(select 1 from overback_private.delivery_outcomes where order_id=o.id)
 or exists(select 1 from overback_private.ledger_journals where source_type='order_delivery' and source_id=o.id)
 then raise exception 'prepaid_cancellation_not_allowed' using errcode='22023';end if;
 if not exists(select 1 from public.order_transfers t join overback_private.ledger_journals j on j.source_type='verified_transfer' and j.source_id=t.order_id and j.reversal_of is null
 join overback_private.finance_subledger_lines s on s.journal_id=j.id and s.line_no=1
 where t.order_id=o.id and t.status='verified' and t.verified_amount=o.total_display and t.currency_code=o.currency_code
 and s.original_amount=t.verified_amount and s.currency_code=t.currency_code
 and exists(select 1 from overback_private.ledger_lines l where l.journal_id=j.id and l.account_code='2200' and l.credit_yer=s.amount_yer)
 and not exists(select 1 from overback_private.ledger_journals r where r.reversal_of=j.id))
 then raise exception 'return_payment_not_verified' using errcode='22023';end if;
 select * into h from overback_private.checkout_holds where id=o.hold_id for update;
 if not found or h.converted_at is null or h.released_at is not null or h.user_id is distinct from o.customer_id then raise exception 'allocation_unavailable' using errcode='22023';end if;
 update overback_private.checkout_holds set released_at=clock_timestamp() where id=h.id;
 update public.customer_orders set status='cancelled',updated_at=clock_timestamp() where id=o.id;
 insert into overback_private.prepaid_cancellations(order_id,actor_id,note) values(o.id,auth.uid(),why);
 insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(o.id,auth.uid(),o.status,'cancelled','verified_prepaid_cancel');
 return 'cancelled';
end $fn$;
revoke all on function overback_private.cancel_verified_prepaid(uuid,text) from public,anon,authenticated;
grant execute on function overback_private.cancel_verified_prepaid(uuid,text) to authenticated;
create function public.overback_cancel_verified_prepaid(p_order uuid,p_note text) returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.cancel_verified_prepaid(p_order,p_note) $fn$;
revoke all on function public.overback_cancel_verified_prepaid(uuid,text) from public,anon,authenticated;
grant execute on function public.overback_cancel_verified_prepaid(uuid,text) to authenticated;

create or replace function overback_private.refund_failed_prepaid(p_order uuid,p_account uuid,p_reference text,p_note text)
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
 if o.payment_method<>'manual_transfer' or not overback_private.prepaid_refund_eligible(o.id)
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
create or replace function overback_private.failed_prepaid_queue(p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.payment_manager() then raise exception 'return_refund_denied' using errcode='42501';end if;
 if p_page is null or p_page not between 0 and 10000 then raise exception 'invalid_return_page' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc,q.order_id desc) from (
 select o.id order_id,o.currency_code,s.original_amount::text amount,s.subaccount_id account_id,a.label account_label,
 o.updated_at created_at,case when f.order_id is null then 'pending' else 'refunded' end status,f.reference
 from public.customer_orders o join public.order_transfers t on t.order_id=o.id and t.status='verified'
 join overback_private.ledger_journals j on j.source_type='verified_transfer' and j.source_id=o.id and j.reversal_of is null
 join overback_private.finance_subledger_lines s on s.journal_id=j.id and s.line_no=1
 join overback_private.finance_subaccounts a on a.id=s.subaccount_id
 left join overback_private.failed_prepaid_refunds f on f.order_id=o.id
 where o.payment_method='manual_transfer' and overback_private.prepaid_refund_eligible(o.id)
 and not exists(select 1 from overback_private.ledger_journals z where z.source_type='order_delivery' and z.source_id=o.id)
 order by o.updated_at desc,o.id desc limit 21 offset p_page*20
 )q),'[]'::jsonb);
end $fn$;
create or replace function overback_private.my_failed_refunds(p_orders uuid[])
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.checkout_customer() then raise exception 'return_access_denied' using errcode='42501';end if;
 if p_orders is null or cardinality(p_orders)>20 or array_position(p_orders,null) is not null then raise exception 'invalid_return_orders' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.order_id) from (
 select o.id order_id,o.currency_code,s.original_amount::text amount,
 case when f.order_id is null then 'pending' else 'refunded' end status
 from public.customer_orders o join public.order_transfers t on t.order_id=o.id and t.status='verified'
 join overback_private.ledger_journals j on j.source_type='verified_transfer' and j.source_id=o.id and j.reversal_of is null
 join overback_private.finance_subledger_lines s on s.journal_id=j.id and s.line_no=1
 left join overback_private.failed_prepaid_refunds f on f.order_id=o.id
 where o.customer_id=auth.uid() and o.id=any(p_orders) and overback_private.prepaid_refund_eligible(o.id) and o.payment_method='manual_transfer'
 and s.original_amount=t.verified_amount and s.currency_code=o.currency_code and t.verified_amount=o.total_display
 and not exists(select 1 from overback_private.ledger_journals z where z.reversal_of=j.id or (z.source_type='order_delivery' and z.source_id=o.id))
 )q),'[]'::jsonb);
end $fn$;
