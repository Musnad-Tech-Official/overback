-- Local fixture: a verified transfer fails delivery and is returned to warehouse.
reset role;
set constraints all deferred;
create temp table qa_failed_prepaid_stock on commit drop as select * from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030';
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare k uuid:='13c00000-0000-4000-8000-000000000001';q jsonb;area uuid:='38000000-0000-4000-8000-000000000001';ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 q:=public.overback_manual_order_quote(k,area,'SAR',ls);
 perform public.overback_place_manual_transfer(k,'phone',area,'QA recipient','777000000','QA address','SAR',ls,q,'12e40000-0000-4000-8000-000000000011');
 insert into storage.objects(bucket_id,name) values('payment-receipts',k::text||'/receipt');
 perform public.overback_submit_manual_transfer(k,'QA-13C-TRANSFER');
 begin perform public.overback_failed_prepaid_queue(0);raise exception 'sales refund queue visible';exception when insufficient_privilege then null;end;
end$$;
reset role;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$declare k uuid:='13c00000-0000-4000-8000-000000000001';begin
 perform public.overback_review_transfer(k,'verify','QA-13C-TRANSFER','104','QA actual funds');
 begin perform public.overback_refund_failed_prepaid(k,'12e40000-0000-4000-8000-000000000010','QA-13C-REFUND','QA too early');raise exception 'early refund accepted';exception when invalid_parameter_value then if sqlerrm<>'failed_prepaid_return_required' then raise;end if;end;
end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$declare k uuid:='13c00000-0000-4000-8000-000000000001';begin
 perform public.overback_change_order(k,'confirm');perform public.overback_prepare_order(k,'prepare',null);perform public.overback_prepare_order(k,'assign','12e30000-0000-4000-8000-000000000020');perform public.overback_prepare_order(k,'ready',null);
end$$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$begin perform public.overback_dispatch_order('13c00000-0000-4000-8000-000000000001');end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"12e30000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"12e30000-0000-4000-8000-000000000021"}',true);
do $$begin perform public.overback_record_delivery('13c00000-0000-4000-8000-000000000001','delivery_failed','0','QA delivery failed');end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$begin perform public.overback_return_dispatched_order('13c00000-0000-4000-8000-000000000001','QA physically returned');end$$;
set constraints all immediate;
reset role;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set constraints all deferred;
set local role authenticated;
do $$declare k uuid:='13c00000-0000-4000-8000-000000000001';a uuid:='12e40000-0000-4000-8000-000000000010';begin
 if not exists(select 1 from jsonb_array_elements(public.overback_failed_prepaid_queue(0)) r where r->>'order_id'=k::text and r->>'status'='pending' and (r->>'amount')::numeric=104) then raise exception 'failed prepaid queue missing';end if;
 begin perform public.overback_refund_failed_prepaid(k,a,'QA WALLET REFUND','QA reused reference');raise exception 'cross workflow duplicate reference accepted';exception when invalid_parameter_value then if sqlerrm<>'refund_reference_already_used' then raise;end if;end;
 if public.overback_refund_failed_prepaid(k,a,'QA-13C-REFUND','QA actual refund')<>'refunded' or public.overback_refund_failed_prepaid(k,a,'QA-13C-REFUND','QA actual refund')<>'refunded' then raise exception 'refund retry';end if;
 if not exists(select 1 from jsonb_array_elements(public.overback_failed_prepaid_queue(0)) r where r->>'order_id'=k::text and r->>'status'='refunded') then raise exception 'refunded queue missing';end if;
end$$;
set constraints all immediate;
reset role;
do $$declare k uuid:='13c00000-0000-4000-8000-000000000001';begin
 if not exists(select 1 from public.inventory_balances b join qa_failed_prepaid_stock q using(variant_id) where b.quantity=q.quantity and b.stock_value_yer=q.stock_value_yer) then raise exception 'failed prepaid stock changed twice';end if;
 if not exists(select 1 from overback_private.finance_account_balance('12e40000-0000-4000-8000-000000000010') b where original_balance=4 and balance_yer=500) then raise exception 'failed prepaid wallet residual';end if;
 if (select count(*) from overback_private.ledger_journals where source_id=k)<>4 or (select coalesce(sum(l.debit_yer-l.credit_yer),0) from overback_private.ledger_journals j join overback_private.ledger_lines l on l.journal_id=j.id where j.source_id=k and l.account_code='2200')<>0 then raise exception 'advance refund accounting mismatch';end if;
end$$;
