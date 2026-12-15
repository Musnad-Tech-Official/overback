-- Full online verified pre-dispatch cancellation and refund, no stock movement.
reset role;
set constraints all deferred;
create temp table qa_cancel_order(id uuid);
grant select,insert on qa_cancel_order to authenticated;
create temp table qa_cancel_stock on commit drop as select * from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare k uuid;q jsonb;a uuid;h uuid;ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 select id into strict a from public.customer_addresses where active;
 q:=public.overback_checkout_quote(a,'SAR',ls);
 h:=(public.overback_reserve_checkout(gen_random_uuid(),a,'SAR',ls,q)->>'hold_id')::uuid;
 k:=public.overback_place_transfer_order(h,'12e40000-0000-4000-8000-000000000011');
 insert into qa_cancel_order values(k);
 insert into storage.objects(bucket_id,name) values('payment-receipts',k::text||'/receipt');
 perform public.overback_submit_transfer(k,'QA-13E-TRANSFER');
 begin perform public.overback_cancel_verified_prepaid(k,'QA forbidden');raise exception 'customer cancellation allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare k uuid:=(select id from qa_cancel_order);a uuid:='12e40000-0000-4000-8000-000000000010';begin
 begin perform public.overback_cancel_verified_prepaid(k,'QA unverified');raise exception 'unverified cancellation allowed';exception when invalid_parameter_value then if sqlerrm<>'return_payment_not_verified' then raise;end if;end;
 perform public.overback_review_transfer(k,'verify','QA-13E-TRANSFER','104','QA actual funds');
 begin perform public.overback_refund_failed_prepaid(k,a,'QA-13E-REFUND','QA premature');raise exception 'refund before cancellation accepted';exception when invalid_parameter_value then if sqlerrm<>'failed_prepaid_return_required' then raise;end if;end;
 if public.overback_cancel_verified_prepaid(k,'QA agreed cancellation')<>'cancelled' or public.overback_cancel_verified_prepaid(k,'QA agreed cancellation')<>'cancelled' then raise exception 'cancel retry';end if;
 if not exists(select 1 from jsonb_array_elements(public.overback_failed_prepaid_queue(0)) r where r->>'order_id'=k::text and r->>'status'='pending') then raise exception 'cancelled refund queue missing';end if;
end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
do $$begin
 if not exists(select 1 from public.customer_orders o join overback_private.checkout_holds h on h.id=o.hold_id where o.id=(select id from qa_cancel_order) and o.status='cancelled' and h.released_at is not null) then raise exception 'cancel hold not released';end if;
end$$;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$begin begin perform public.overback_dispatch_order((select id from qa_cancel_order));raise exception 'cancelled dispatch accepted';exception when invalid_parameter_value then if sqlerrm<>'invalid_order_state' then raise;end if;end;end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$begin if not exists(select 1 from jsonb_array_elements(public.overback_my_failed_refunds(array[(select id from qa_cancel_order)])) r where r->>'status'='pending') then raise exception 'customer pending refund missing';end if;end$$;
reset role;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare k uuid:=(select id from qa_cancel_order);a uuid:='12e40000-0000-4000-8000-000000000010';begin
 if public.overback_refund_failed_prepaid(k,a,'QA-13E-REFUND','QA actual payout')<>'refunded' or public.overback_refund_failed_prepaid(k,a,'QA-13E-REFUND','QA actual payout')<>'refunded' then raise exception 'cancel refund retry';end if;
end$$;
set constraints all immediate;
reset role;
do $$declare k uuid:=(select id from qa_cancel_order);begin
 if exists(select 1 from public.inventory_movements where request_id=k) or not exists(select 1 from public.inventory_balances b join qa_cancel_stock q using(variant_id) where b.quantity=q.quantity and b.stock_value_yer=q.stock_value_yer) then raise exception 'cancelled stock moved';end if;
 if (select count(*) from overback_private.ledger_journals where source_id=k)<>2 or (select coalesce(sum(l.debit_yer-l.credit_yer),0) from overback_private.ledger_journals j join overback_private.ledger_lines l on l.journal_id=j.id where j.source_id=k and l.account_code='2200')<>0 then raise exception 'cancel refund accounting mismatch';end if;
 if not exists(select 1 from overback_private.finance_account_balance('12e40000-0000-4000-8000-000000000010') b where original_balance=4 and balance_yer=500) then raise exception 'cancel wallet residual';end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$begin if not exists(select 1 from jsonb_array_elements(public.overback_my_failed_refunds(array[(select id from qa_cancel_order)])) r where r->>'status'='refunded' and (r->>'amount')::numeric=104) then raise exception 'customer cancelled refund missing';end if;end$$;
reset role;
