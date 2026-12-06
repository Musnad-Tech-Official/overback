-- Local fixture only. Runs after POS tests, both rollback and disposable committed QA.
reset role;
set constraints all deferred;
insert into auth.users(id,email,email_confirmed_at,is_anonymous) values('12e30000-0000-4000-8000-000000000020','manual-courier-qa@example.invalid',now(),false);
insert into auth.sessions(id,user_id) values('12e30000-0000-4000-8000-000000000021','12e30000-0000-4000-8000-000000000020');
insert into public.staff_memberships(user_id,role,active) values('12e30000-0000-4000-8000-000000000020','courier',true);
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
create temporary table qa_manual_lifecycle_baseline on commit drop as
select i.quantity,i.stock_value_yer,a.id as drawer,b.original_balance,b.balance_yer
from public.inventory_balances i cross join overback_private.finance_subaccounts a
cross join lateral overback_private.finance_account_balance(a.id) b
where i.variant_id='34050000-0000-4000-8000-000000000030' and a.identity_key='qa-cutover-sar';
do $$begin if (select count(*) from qa_manual_lifecycle_baseline)<>1 then raise exception 'manual lifecycle fixture missing';end if;end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare k uuid;q jsonb;n int;a uuid:='38000000-0000-4000-8000-000000000001';c uuid:='12e30000-0000-4000-8000-000000000020';lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 for n in 1..2 loop
  k:=case when n=1 then '12e30000-0000-4000-8000-000000000001'::uuid else '12e30000-0000-4000-8000-000000000002'::uuid end;
  q:=public.overback_manual_order_quote(k,a,'SAR',lines);
  if (q->>'total_display')::numeric<>104 then raise exception 'manual lifecycle FX mismatch';end if;
  if public.overback_place_manual_order(k,case when n=1 then 'phone' else 'whatsapp' end,a,'QA recipient','777000000','QA delivery address','SAR',lines,q) is distinct from k then raise exception 'manual create failed';end if;
  if public.overback_change_order(k,'confirm')<>'confirmed' or public.overback_prepare_order(k,'prepare',null)<>'preparing' or public.overback_prepare_order(k,'assign',c)<>'preparing' or public.overback_prepare_order(k,'ready',null)<>'ready_for_dispatch' then raise exception 'manual preparation failed';end if;
 end loop;
end$$;
set constraints all immediate;
reset role;
do $$begin
 if (select quantity from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030')<>(select quantity from qa_manual_lifecycle_baseline) or exists(select 1 from overback_private.ledger_journals where source_id in ('12e30000-0000-4000-8000-000000000001','12e30000-0000-4000-8000-000000000002')) then raise exception 'manual preparation premature accounting';end if;
end$$;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set constraints all deferred;
set local role authenticated;
do $$declare k uuid;begin
 foreach k in array array['12e30000-0000-4000-8000-000000000001'::uuid,'12e30000-0000-4000-8000-000000000002'::uuid] loop
  if public.overback_dispatch_order(k)<>'out_for_delivery' or public.overback_dispatch_order(k)<>'out_for_delivery' then raise exception 'manual dispatch retry failed';end if;
 end loop;
end$$;
-- Flush under authenticated, not postgres: catch deferred privilege regression.
set constraints all immediate;
reset role;
do $$begin
 if (select quantity from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030')<>(select quantity-2 from qa_manual_lifecycle_baseline) then raise exception 'manual dispatch quantity mismatch';end if;
end$$;
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"12e30000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"12e30000-0000-4000-8000-000000000021"}',true);
do $$declare good uuid:='12e30000-0000-4000-8000-000000000001';bad uuid:='12e30000-0000-4000-8000-000000000002';amt text;begin
 select q->>'due_at_delivery' into strict amt from jsonb_array_elements(public.overback_courier_queue(0)) q where q->>'order_id'=good::text and q->>'phone'='777000000';
 if amt::numeric<>104 then raise exception 'manual courier amount mismatch';end if;
 begin perform public.overback_record_delivery(good,'delivered','0','QA wrong cash');raise exception 'manual wrong collection accepted';exception when invalid_parameter_value then if sqlerrm<>'collection_mismatch' then raise;end if;end;
 if public.overback_record_delivery(good,'delivered',amt,'QA exact cash')<>'delivered' or public.overback_record_delivery(good,'delivered',amt,'QA exact cash')<>'delivered' then raise exception 'manual delivery retry failed';end if;
 if public.overback_record_delivery(bad,'delivery_failed','0','QA no answer')<>'delivery_failed' then raise exception 'manual failed outcome missing';end if;
 if exists(select 1 from jsonb_array_elements(public.overback_courier_queue(0)) q where q->>'order_id'=good::text and q->>'phone' is not null) then raise exception 'completed manual contact leak';end if;
end$$;
set constraints all immediate;
reset role;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
select set_config('qa.manual_lifecycle_drawer',(select drawer::text from qa_manual_lifecycle_baseline),true);
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare good uuid:='12e30000-0000-4000-8000-000000000001';a uuid:=current_setting('qa.manual_lifecycle_drawer')::uuid;amt text;begin
 select q->>'amount' into strict amt from jsonb_array_elements(public.overback_collection_queue(false,0)) q where q->>'order_id'=good::text;
 if public.overback_settle_accounted_collection(good,a,amt,'QA exact cash received')<>'settled' or public.overback_settle_accounted_collection(good,a,amt,'QA exact cash received')<>'settled' then raise exception 'manual settlement retry failed';end if;
end$$;
set constraints all immediate;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set constraints all deferred;
set local role authenticated;
do $$declare bad uuid:='12e30000-0000-4000-8000-000000000002';begin
 if public.overback_return_dispatched_order(bad,'QA full physical return')<>'returned_to_warehouse' or public.overback_return_dispatched_order(bad,'QA full physical return')<>'returned_to_warehouse' then raise exception 'manual return retry failed';end if;
end$$;
set constraints all immediate;
reset role;
do $$declare good uuid:='12e30000-0000-4000-8000-000000000001';bad uuid:='12e30000-0000-4000-8000-000000000002';base record;cash record;cost numeric;begin
 select * into strict base from qa_manual_lifecycle_baseline;
 select * into strict cash from overback_private.finance_account_balance(base.drawer);
 select sum(cost_yer) into cost from overback_private.order_stock_issue_lines where order_id=good;
 if cost is distinct from 120::numeric or cash.original_balance is distinct from base.original_balance+104 or cash.balance_yer is distinct from base.balance_yer+13000 then raise exception 'manual lifecycle drawer/cost mismatch';end if;
 if not exists(select 1 from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030' and quantity=base.quantity-1 and stock_value_yer=base.stock_value_yer-cost) then raise exception 'manual return stock/value mismatch';end if;
 if (select count(*) from overback_private.ledger_journals where source_id=good and source_type in ('stock_dispatch','order_delivery','courier_settlement'))<>3
 or (select count(*) from overback_private.ledger_journals where source_id=bad and source_type in ('stock_dispatch','stock_return'))<>2
 or (select count(*) from overback_private.ledger_journals where source_id in (good,bad))<>5 then raise exception 'manual source journal counts mismatch';end if;
 if not exists(select 1 from overback_private.ledger_journals j join overback_private.ledger_lines l on l.journal_id=j.id where j.source_id=good and j.source_type='order_delivery' and l.account_code='4100' and l.credit_yer=12500)
 or not exists(select 1 from overback_private.ledger_journals j join overback_private.ledger_lines l on l.journal_id=j.id where j.source_id=good and j.source_type='order_delivery' and l.account_code='4110' and l.credit_yer=500) then raise exception 'manual revenue split mismatch';end if;
 if exists(select 1 from overback_private.courier_collections where order_id=bad) or (select coalesce(sum(debit_yer-credit_yer),0) from overback_private.ledger_lines where account_code in ('1120','1210'))<>0 then raise exception 'manual custody or in-transit residual';end if;
 if (select sum(stock_value_yer) from public.inventory_balances) is distinct from (select sum(debit_yer-credit_yer) from overback_private.ledger_lines where account_code='1200') then raise exception 'manual inventory ledger mismatch';end if;
end$$;
\echo 'Manual lifecycle SQL verification complete'
