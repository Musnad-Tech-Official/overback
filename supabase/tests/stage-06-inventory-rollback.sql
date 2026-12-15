-- Local transaction only; reuses catalog QA fixtures, no live test rows.
update public.staff_memberships set active=true,role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $test$
declare supplier uuid; variant uuid:='34050000-0000-4000-8000-000000000030'; lot uuid; r jsonb; repeat_result jsonb; payload jsonb;
begin
 if not overback_private.inventory_manager() or overback_private.catalog_manager() then raise exception 'inventory role incorrect';end if;
 insert into public.inventory_suppliers(name_ar) values('QA supplier') returning id into supplier;
 payload:=jsonb_build_object('supplier_id',supplier,'supplier_reference','QA-INV-1','lines',jsonb_build_array(
 jsonb_build_object('variant_id',variant,'lot_code','A','quantity','10','unit_cost_yer','100'),
 jsonb_build_object('variant_id',variant,'lot_code','B','quantity','5','unit_cost_yer','160','expires_on',((now() at time zone 'Asia/Aden')::date+5)::text)));
 r:=public.overback_post_inventory('receive','36000000-0000-4000-8000-000000000001',payload);
 repeat_result:=public.overback_post_inventory('receive','36000000-0000-4000-8000-000000000001',payload);
 if r<>repeat_result or (select count(*) from public.purchase_receipts)<>1 then raise exception 'duplicate receipt posted';end if;
 if (select quantity from public.inventory_balances where variant_id=variant) is distinct from 15::bigint or (select stock_value_yer from public.inventory_balances where variant_id=variant) is distinct from 1800::numeric then raise exception 'receipt balance/value mismatch';end if;
 begin perform public.overback_post_inventory('receive','36000000-0000-4000-8000-000000000002',payload);raise exception 'duplicate reference accepted';exception when unique_violation then null;end;
 begin perform public.overback_post_inventory('receive','36000000-0000-4000-8000-000000000001',jsonb_set(payload,'{supplier_reference}','"OTHER"'));raise exception 'request reuse accepted';exception when invalid_parameter_value then null;end;
 select id into strict lot from public.inventory_lots where lot_code='A' and variant_id=variant;
 perform public.overback_post_inventory('damage','36000000-0000-4000-8000-000000000003',jsonb_build_object('lot_id',lot,'expected_quantity','10','counted_quantity','8','reason','QA damage'));
 if (select quantity from public.inventory_balances where variant_id=variant) is distinct from 13::bigint or (select stock_value_yer from public.inventory_balances where variant_id=variant) is distinct from 1560::numeric then raise exception 'moving average mismatch';end if;
 begin perform public.overback_post_inventory('stocktake','36000000-0000-4000-8000-000000000004',jsonb_build_object('lot_id',lot,'expected_quantity','10','counted_quantity','7','reason','QA stale'));raise exception 'stale count accepted';exception when serialization_failure then null;end;
 begin update public.inventory_balances set quantity=999 where variant_id=variant;raise exception 'direct balance update allowed';exception when insufficient_privilege then null;end;
 begin delete from public.inventory_movements;raise exception 'ledger delete allowed';exception when insufficient_privilege then null;end;
 if (select count(*) from public.inventory_movements)<>3 then raise exception 'ledger mismatch';end if;
end $test$;
reset role;
set local role anon;
do $test$ begin
 if not exists(select 1 from public.catalog_offers where variant_id='34050000-0000-4000-8000-000000000030' and in_stock) then raise exception 'public stock flag missing';end if;
 begin perform count(*) from public.inventory_balances;raise exception 'anonymous stock valuation visible';exception when insufficient_privilege then null;end;
 begin perform count(*) from public.inventory_suppliers;raise exception 'anonymous supplier read allowed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
-- Simulate passing expiry in local QA; remove non-expiring lot from availability.
update public.inventory_lots set expires_on=(now() at time zone 'Asia/Aden')::date-1;
set local role anon;
do $test$ begin
 if exists(select 1 from public.catalog_offers where variant_id='34050000-0000-4000-8000-000000000030' and in_stock) then raise exception 'expired stock advertised';end if;
end $test$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000099","role":"authenticated","is_anonymous":false}',true);
do $test$ begin
 if exists(select 1 from public.inventory_balances) then raise exception 'customer cost access';end if;
 begin perform public.overback_post_inventory('receive','36000000-0000-4000-8000-000000000005','{}');raise exception 'customer inventory mutation allowed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
