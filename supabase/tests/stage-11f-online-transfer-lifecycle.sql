-- Full online manual-transfer journey with active accounting, entirely rolled back.
reset role;
set constraints all immediate;
savepoint qa_online_transfer_lifecycle;
set constraints all deferred;
create temp table qa_online_transfer_baseline on commit drop as
select b.quantity,b.stock_value_yer,a.original_balance,a.balance_yer
from public.inventory_balances b cross join overback_private.finance_account_balance('12e40000-0000-4000-8000-000000000010') a
where b.variant_id='34050000-0000-4000-8000-000000000030';
do $$begin if (select count(*) from qa_online_transfer_baseline)<>1 then raise exception 'missing online transfer baseline';end if;end$$;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
set local role authenticated;
insert into storage.objects(bucket_id,name) values('catalog-media','payment-logos/14f10000-0000-4000-8000-000000000001.webp');
update public.payment_destinations set logo_path='payment-logos/14f10000-0000-4000-8000-000000000001.webp' where id='12e40000-0000-4000-8000-000000000011';
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare a uuid;q jsonb;h uuid;o uuid;req uuid:=gen_random_uuid();d uuid:='12e40000-0000-4000-8000-000000000011';ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 if public.overback_customer_checkout_ready() is distinct from true then raise exception 'online transfer checkout blocked';end if;
 select id into strict a from public.customer_addresses where active;
 q:=public.overback_checkout_quote(a,'SAR',ls);
 if (q->>'total_display')::numeric<>104 then raise exception 'online transfer quote mismatch';end if;
 h:=(public.overback_reserve_checkout(req,a,'SAR',ls,q)->>'hold_id')::uuid;
 o:=public.overback_place_transfer_order(h,d);
 if public.overback_place_transfer_order(h,d) is distinct from o then raise exception 'online transfer conversion replay';end if;
 if not exists(select 1 from public.order_transfers where order_id=o and expected_amount=104 and destination_snapshot->>'logo_path'='payment-logos/14f10000-0000-4000-8000-000000000001.webp' and status='awaiting_proof') then raise exception 'online transfer snapshot mismatch';end if;
 begin perform public.overback_submit_transfer(o,'QA-ONLINE-FULL');raise exception 'missing screenshot accepted';exception when invalid_parameter_value then if sqlerrm<>'receipt_missing' then raise;end if;end;
 -- Local storage metadata fixture exercises policy; it is not a physical image upload.
 insert into storage.objects(bucket_id,name) values('payment-receipts',o::text||'/receipt');
 if not public.overback_receipt_present(o) then raise exception 'online receipt presence';end if;
 if public.overback_submit_transfer(o,'QA-ONLINE-FULL')<>'submitted' or public.overback_submit_transfer(o,'QA-ONLINE-FULL')<>'submitted' then raise exception 'online receipt replay';end if;
 perform set_config('qa.online_transfer_order',o::text,true);
end$$;
reset role;
do $$begin
 if exists(select 1 from overback_private.ledger_journals where source_id=current_setting('qa.online_transfer_order')::uuid) then raise exception 'receipt submission posted funds';end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"13b00000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"13b00000-0000-4000-8000-000000000021"}',true);
do $$declare o uuid:=current_setting('qa.online_transfer_order')::uuid;begin
 if exists(select 1 from public.order_transfers where order_id=o) or exists(select 1 from storage.objects where bucket_id='payment-receipts' and name=o::text||'/receipt') then raise exception 'foreign online transfer exposed';end if;
 begin perform public.overback_receipt_present(o);raise exception 'foreign receipt query accepted';exception when insufficient_privilege then null;end;
end$$;
reset role;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid:=current_setting('qa.online_transfer_order')::uuid;begin
 begin perform public.overback_review_transfer(o,'verify','QA-ONLINE-FULL','103','QA wrong amount');raise exception 'wrong verification accepted';exception when invalid_parameter_value then null;end;
 if public.overback_review_transfer(o,'verify','QA-ONLINE-FULL','104','QA verified funds')<>'verified' or public.overback_review_transfer(o,'verify','QA-ONLINE-FULL','104','QA verified funds')<>'verified' then raise exception 'online verification replay';end if;
end$$;
set constraints all immediate;
reset role;
do $$begin
 if (select count(*) from overback_private.ledger_journals where source_id=current_setting('qa.online_transfer_order')::uuid and source_type='verified_transfer')<>1 then raise exception 'online verification journal count';end if;
end$$;
set constraints all deferred;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$declare o uuid:=current_setting('qa.online_transfer_order')::uuid;c uuid:='12e30000-0000-4000-8000-000000000020';begin
 if public.overback_change_order(o,'confirm')<>'confirmed' or public.overback_prepare_order(o,'prepare',null)<>'preparing' or public.overback_prepare_order(o,'assign',c)<>'preparing' or public.overback_prepare_order(o,'ready',null)<>'ready_for_dispatch' then raise exception 'online prepaid preparation';end if;
end$$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$begin if public.overback_dispatch_order(current_setting('qa.online_transfer_order')::uuid)<>'out_for_delivery' then raise exception 'online prepaid dispatch';end if;end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"12e30000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"12e30000-0000-4000-8000-000000000021"}',true);
do $$declare o uuid:=current_setting('qa.online_transfer_order')::uuid;begin
 begin perform public.overback_record_delivery(o,'delivered','104','QA extra cash');raise exception 'prepaid double collection';exception when invalid_parameter_value then if sqlerrm<>'collection_mismatch' then raise;end if;end;
 if public.overback_record_delivery(o,'delivered','0','QA online prepaid delivered')<>'delivered' then raise exception 'online prepaid delivery';end if;
end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare o uuid:=current_setting('qa.online_transfer_order')::uuid;k uuid;s jsonb;begin
 s:=public.overback_my_return_summaries(array[o]);
 if jsonb_array_length(s)<>1 or s->0->>'eligible'<>'true' or (s->0->>'refund_amount')::numeric<>100 then raise exception 'online prepaid refund quote';end if;
 k:=public.overback_request_my_return(o,'QA online prepaid return');
 if public.overback_request_my_return(o,'QA online prepaid return') is distinct from k then raise exception 'online prepaid return replay';end if;
 perform set_config('qa.online_transfer_return',k::text,true);
end$$;
reset role;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$begin if public.overback_review_customer_return(current_setting('qa.online_transfer_return')::uuid,true,'QA approved')<>'approved' then raise exception 'online prepaid return review';end if;end$$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$begin if public.overback_inspect_customer_return(current_setting('qa.online_transfer_return')::uuid,true,'QA resellable')<>'received' then raise exception 'online prepaid restock';end if;end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
-- Reconcile each daily delivered total against the existing authorized period report.
do $trend$
declare
 today date := (now() at time zone 'Asia/Aden')::date;
 overview jsonb := public.overback_store_overview(today,today);
 expected jsonb;
begin
 select jsonb_object_agg(currency,total) into expected from (
   select e->>'currency_code' currency,
          coalesce(sum((e->>'gross_order_value')::numeric) filter(where e->>'status'='delivered'),0) total
   from jsonb_array_elements(public.overback_order_operations_report(today,today)->'rows') e group by 1
 ) r;
 if coalesce((expected->>'SAR')::numeric,0)<104 then raise exception 'missing delivered SAR fixture';end if;
 if (select jsonb_object_agg(e->>'currency_code',(e->>'delivered_gross')::numeric)
     from jsonb_array_elements(overview->'trend') e where e->>'day'=today::text)
    is distinct from expected then raise exception 'daily currency reconciliation failed';end if;
end $trend$;
do $$declare k uuid:=current_setting('qa.online_transfer_return')::uuid;a uuid:='12e40000-0000-4000-8000-000000000010';begin
 begin perform public.overback_refund_customer_return(k,current_setting('qa.manual_lifecycle_drawer')::uuid,'QA-ONLINE-WRONG','QA wrong account');raise exception 'wrong refund account';exception when invalid_parameter_value then if sqlerrm<>'return_original_account_required' then raise;end if;end;
 if public.overback_refund_customer_return(k,a,'QA-ONLINE-REFUND','QA actual payout')<>'refunded' or public.overback_refund_customer_return(k,a,'QA-ONLINE-REFUND','QA actual payout')<>'refunded' then raise exception 'online prepaid refund replay';end if;
end$$;
set constraints all immediate;
reset role;
do $$declare o uuid:=current_setting('qa.online_transfer_order')::uuid;k uuid:=current_setting('qa.online_transfer_return')::uuid;b record;begin
 select * into strict b from qa_online_transfer_baseline;
 if not exists(select 1 from overback_private.finance_account_balance('12e40000-0000-4000-8000-000000000010') a where a.original_balance=b.original_balance+4 and a.balance_yer=b.balance_yer+500) then raise exception 'online prepaid net wallet mismatch';end if;
 if not exists(select 1 from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030' and quantity=b.quantity and stock_value_yer=b.stock_value_yer) then raise exception 'online prepaid returned inventory mismatch';end if;
 if exists(select 1 from overback_private.courier_collections where order_id=o) or (select count(*) from overback_private.ledger_journals where source_id in(o,k))<>5 then raise exception 'online prepaid journal/custody mismatch';end if;
 if (select coalesce(sum(l.debit_yer-l.credit_yer),0) from overback_private.ledger_journals j join overback_private.ledger_lines l on j.id=l.journal_id where j.source_id in(o,k) and l.account_code in('2200','2210','1210','1120'))<>0 then raise exception 'online prepaid unsettled control balance';end if;
 if (select sum(stock_value_yer) from public.inventory_balances) is distinct from (select sum(debit_yer-credit_yer) from overback_private.ledger_lines where account_code='1200') then raise exception 'online prepaid inventory control mismatch';end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$begin
 if not exists(select 1 from jsonb_array_elements(public.overback_my_return_summaries(array[current_setting('qa.online_transfer_order')::uuid])) x where x->>'status'='refunded' and (x->>'refund_amount')::numeric=100) then raise exception 'online prepaid customer refund tracking';end if;
end$$;
reset role;
rollback to savepoint qa_online_transfer_lifecycle;
release savepoint qa_online_transfer_lifecycle;
set constraints all deferred;
\echo 'Full online transfer and return lifecycle checked in isolated savepoint'
