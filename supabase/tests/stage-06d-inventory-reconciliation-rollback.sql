savepoint qa_inventory_reconciliation;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $test$ declare r jsonb;begin
 r:=public.overback_inventory_reconciliation(0,false);
 if jsonb_array_length(r)=0 then raise exception 'missing fixture';end if;
 if exists(select 1 from jsonb_array_elements(r) x where x->>'lot_difference'<>'0' or x->>'movement_difference'<>'0') then raise exception 'initial mismatch';end if;
 if jsonb_array_length(public.overback_inventory_reconciliation())<>0 then raise exception 'false discrepancy';end if;
 begin perform public.overback_inventory_reconciliation(-1,true);raise exception 'invalid page accepted';exception when invalid_parameter_value then null;end;
end $test$;
reset role;
-- Deliberately corrupt a disposable fixture under the test superuser only.
update public.inventory_balances set quantity=quantity+1 where variant_id=(select variant_id from public.inventory_lots l join public.purchase_receipts r on r.id=l.receipt_id where r.supplier_reference='QA-INV-1' and l.lot_code='A');
set local role authenticated;
do $test$ declare r jsonb;begin
 r:=public.overback_inventory_reconciliation();
 if jsonb_array_length(r)<>1 or r->0->>'lot_difference'<>'1' or r->0->>'movement_difference'<>'1' then raise exception 'missed discrepancy';end if;
 if jsonb_array_length(public.overback_inventory_reconciliation(1,true))<>0 then raise exception 'paging';end if;
end $test$;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000099","role":"authenticated","is_anonymous":false}',true);
do $test$ begin
 begin perform public.overback_inventory_reconciliation();raise exception 'customer reconciliation access';exception when insufficient_privilege then null;end;
end $test$;
reset role;
set local role anon;
do $test$ begin
 begin perform public.overback_inventory_reconciliation();raise exception 'anonymous reconciliation access';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_inventory_reconciliation;
release savepoint qa_inventory_reconciliation;
