-- Isolated regression using the existing hosted-commerce qualification fixtures.
reset role;
set constraints all immediate;
savepoint qa_concurrent_customer_transfers;
set constraints all deferred;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
set local role authenticated;
do $test$
declare a uuid;q jsonb;h1 uuid;h2 uuid;h3 uuid;h4 uuid;o1 uuid;o2 uuid;o3 uuid;cod uuid;d uuid:='12e40000-0000-4000-8000-000000000011';ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';history jsonb;
begin
 select id into strict a from public.customer_addresses where active;
 q:=public.overback_checkout_quote(a,'SAR',ls);
 h1:=(public.overback_reserve_checkout(gen_random_uuid(),a,'SAR',ls,q)->>'hold_id')::uuid;
 o1:=public.overback_place_transfer_order(h1,d);
 if public.overback_place_transfer_order(h1,d) is distinct from o1 then raise exception 'conversion replay mismatch';end if;
 q:=public.overback_checkout_quote(a,'SAR',ls);
 h2:=(public.overback_reserve_checkout(gen_random_uuid(),a,'SAR',ls,q)->>'hold_id')::uuid;
 begin perform public.overback_place_transfer_order(h2,d);raise exception 'second unpaid order accepted';exception when invalid_parameter_value then if sqlerrm<>'pending_transfer_exists' then raise;end if;end;
 insert into storage.objects(bucket_id,name) values('payment-receipts',o1::text||'/receipt');
 if public.overback_submit_transfer(o1,'QA-CONCURRENT-1')<>'submitted' then raise exception 'submit failed';end if;
 o2:=public.overback_place_transfer_order(h2,d);
 if o1=o2 or public.overback_place_transfer_order(h2,d) is distinct from o2 then raise exception 'independent order identity mismatch';end if;
 if not exists(select 1 from public.order_transfers where order_id=o2 and status='awaiting_proof') then raise exception 'second transfer missing';end if;
 insert into storage.objects(bucket_id,name) values('payment-receipts',o2::text||'/receipt');
 if public.overback_submit_transfer(o2,'QA-CONCURRENT-2')<>'submitted' then raise exception 'second submit failed';end if;
 q:=public.overback_checkout_quote(a,'SAR',ls);
 h3:=(public.overback_reserve_checkout(gen_random_uuid(),a,'SAR',ls,q)->>'hold_id')::uuid;
 o3:=public.overback_place_transfer_order(h3,d);
 insert into storage.objects(bucket_id,name) values('payment-receipts',o3::text||'/receipt');
 if public.overback_submit_transfer(o3,'QA-CONCURRENT-3')<>'submitted' then raise exception 'third submit failed';end if;
 if (select count(*) from public.order_transfers where order_id in (o1,o2,o3) and status='submitted')<>3 then raise exception 'expected three independently submitted transfers';end if;
 -- The fourth transfer must fail without consuming the hold; COD remains possible.
 q:=public.overback_checkout_quote(a,'SAR',ls);
 h4:=(public.overback_reserve_checkout(gen_random_uuid(),a,'SAR',ls,q)->>'hold_id')::uuid;
 begin perform public.overback_place_transfer_order(h4,d);raise exception 'fourth transfer accepted';exception when invalid_parameter_value then if sqlerrm<>'pending_transfer_limit' then raise;end if;end;
 if exists(select 1 from public.customer_orders where hold_id=h4) then raise exception 'failed conversion created an order';end if;
 if public.overback_place_transfer_order(h1,d) is distinct from o1 then raise exception 'existing transfer replay blocked by cap';end if;
 cod:=public.overback_place_cod_order(h4);
 if not exists(select 1 from public.customer_orders where id=cod and hold_id=h4 and payment_method='cash_on_delivery') then raise exception 'COD blocked by transfer limit';end if;
 if exists(select 1 from public.order_transfers where order_id=cod) then raise exception 'COD created transfer record';end if;
 history:=public.overback_customer_order_timeline(o1);
 if not exists(select 1 from jsonb_array_elements(history) x where x->>'status'='pending_confirmation' and x->>'created_at' is not null) or exists(select 1 from jsonb_array_elements(history) x where x?'actor_id' or x?'reason') then raise exception 'timeline contract mismatch';end if;
 perform set_config('qa.concurrent_order',o1::text,true);
 perform set_config('qa.concurrent_orders',array[o1,o2,o3]::text,true);
end $test$;
reset role;
do $test$ begin
 if exists(select 1 from overback_private.ledger_journals where source_id=any(current_setting('qa.concurrent_orders')::uuid[])) then raise exception 'unverified transfer posted funds';end if;
end $test$;
select set_config('request.jwt.claims','{"sub":"13b00000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"13b00000-0000-4000-8000-000000000021"}',true);
set local role authenticated;
do $test$ begin
 begin perform public.overback_customer_order_timeline(current_setting('qa.concurrent_order')::uuid);raise exception 'foreign timeline accepted';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_concurrent_customer_transfers;
release savepoint qa_concurrent_customer_transfers;
set constraints all deferred;
\echo 'Concurrent transfer and customer timeline regression checked'
