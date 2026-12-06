-- Local fixture: a verified transfer fails delivery and is returned to warehouse.
reset role;
set constraints all deferred;
create temp table qa_own_failed_stock on commit drop as select * from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030';
create temp table qa_own_failed_order(id uuid);
grant select,insert on qa_own_failed_order to authenticated;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare k uuid;q jsonb;a uuid;h uuid;ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 select id into strict a from public.customer_addresses where active;
 q:=public.overback_checkout_quote(a,'SAR',ls);
 h:=(public.overback_reserve_checkout(gen_random_uuid(),a,'SAR',ls,q)->>'hold_id')::uuid;
 k:=public.overback_place_transfer_order(h,'12e40000-0000-4000-8000-000000000011');
 insert into qa_own_failed_order values(k);
 insert into storage.objects(bucket_id,name) values('payment-receipts',k::text||'/receipt');
 perform public.overback_submit_transfer(k,'QA-13D-TRANSFER');
 if jsonb_array_length(public.overback_my_failed_refunds(array[k]))<>0 then raise exception 'premature failed refund summary';end if;
 begin perform public.overback_failed_prepaid_queue(0);raise exception 'customer finance queue visible';exception when insufficient_privilege then null;end;
end$$;
reset role;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare k uuid:=(select id from qa_own_failed_order);begin
 perform public.overback_review_transfer(k,'verify','QA-13D-TRANSFER','104','QA actual funds');
 begin perform public.overback_refund_failed_prepaid(k,'12e40000-0000-4000-8000-000000000010','QA-13D-REFUND','QA too early');raise exception 'early refund accepted';exception when invalid_parameter_value then if sqlerrm<>'failed_prepaid_return_required' then raise;end if;end;
end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$declare k uuid:=(select id from qa_own_failed_order);begin
 perform public.overback_change_order(k,'confirm');perform public.overback_prepare_order(k,'prepare',null);perform public.overback_prepare_order(k,'assign','12e30000-0000-4000-8000-000000000020');perform public.overback_prepare_order(k,'ready',null);
end$$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$begin perform public.overback_dispatch_order((select id from qa_own_failed_order));end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"12e30000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"12e30000-0000-4000-8000-000000000021"}',true);
do $$begin perform public.overback_record_delivery((select id from qa_own_failed_order),'delivery_failed','0','QA delivery failed');end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$begin perform public.overback_return_dispatched_order((select id from qa_own_failed_order),'QA physically returned');end$$;
set constraints all immediate;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare k uuid:=(select id from qa_own_failed_order);s jsonb;begin
 s:=public.overback_my_failed_refunds(array[k,'13c00000-0000-4000-8000-000000000001'::uuid]);
 if jsonb_array_length(s)<>1 or s->0->>'status'<>'pending' or (s->0->>'amount')::numeric<>104 or (select count(*) from jsonb_object_keys(s->0))<>4 then raise exception 'owner failed refund pending mismatch';end if;
end$$;
select set_config('request.jwt.claims','{"sub":"13b00000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"13b00000-0000-4000-8000-000000000021"}',true);
do $$begin if jsonb_array_length(public.overback_my_failed_refunds(array[(select id from qa_own_failed_order)]))<>0 then raise exception 'foreign failed refund visible';end if;end$$;
reset role;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare k uuid:=(select id from qa_own_failed_order);a uuid:='12e40000-0000-4000-8000-000000000010';begin
 if not exists(select 1 from jsonb_array_elements(public.overback_failed_prepaid_queue(0)) r where r->>'order_id'=k::text and r->>'status'='pending' and (r->>'amount')::numeric=104) then raise exception 'failed prepaid queue missing';end if;
 begin perform public.overback_refund_failed_prepaid(k,a,'QA WALLET REFUND','QA reused reference');raise exception 'cross workflow duplicate reference accepted';exception when invalid_parameter_value then if sqlerrm<>'refund_reference_already_used' then raise;end if;end;
 if public.overback_refund_failed_prepaid(k,a,'QA-13D-REFUND','QA actual refund')<>'refunded' or public.overback_refund_failed_prepaid(k,a,'QA-13D-REFUND','QA actual refund')<>'refunded' then raise exception 'refund retry';end if;
 if not exists(select 1 from jsonb_array_elements(public.overback_failed_prepaid_queue(0)) r where r->>'order_id'=k::text and r->>'status'='refunded') then raise exception 'refunded queue missing';end if;
end$$;
set constraints all immediate;
reset role;
do $$declare k uuid:=(select id from qa_own_failed_order);begin
 if not exists(select 1 from public.inventory_balances b join qa_own_failed_stock q using(variant_id) where b.quantity=q.quantity and b.stock_value_yer=q.stock_value_yer) then raise exception 'failed prepaid stock changed twice';end if;
 if not exists(select 1 from overback_private.finance_account_balance('12e40000-0000-4000-8000-000000000010') b where original_balance=4 and balance_yer=500) then raise exception 'failed prepaid wallet residual';end if;
 if (select count(*) from overback_private.ledger_journals where source_id=k)<>4 or (select coalesce(sum(l.debit_yer-l.credit_yer),0) from overback_private.ledger_journals j join overback_private.ledger_lines l on l.journal_id=j.id where j.source_id=k and l.account_code='2200')<>0 then raise exception 'advance refund accounting mismatch';end if;
end$$;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare s jsonb:=public.overback_my_failed_refunds(array[(select id from qa_own_failed_order)]);begin
 if jsonb_array_length(s)<>1 or s->0->>'status'<>'refunded' or (s->0->>'amount')::numeric<>104 then raise exception 'own completed refund missing';end if;
 begin perform public.overback_my_failed_refunds(array_fill(gen_random_uuid(),array[21]));raise exception 'unbounded summary';exception when invalid_parameter_value then null;end;
end$$;
reset role;
set local role anon;
do $$begin begin perform public.overback_my_failed_refunds('{}'::uuid[]);raise exception 'anon refund summary';exception when insufficient_privilege then null;end;end$$;
reset role;
