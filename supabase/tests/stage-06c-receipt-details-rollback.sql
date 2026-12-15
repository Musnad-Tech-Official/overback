savepoint qa_receipt_details;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $test$ declare rid uuid; d jsonb; a jsonb;begin
 select id into strict rid from public.purchase_receipts where supplier_reference='QA-INV-1';
 d:=public.overback_inventory_receipt_detail(rid);
 if (d->>'total_yer')::numeric<>1800 or d->>'lot_count'<>'2' then raise exception 'receipt original total';end if;
 select value into a from jsonb_array_elements(d->'lots') where value->>'lot_code'='A';
 if a->>'received_quantity'<>'10' or a->>'current_quantity'<>'8' or (a->>'received_cost_yer')::numeric<>1000 then raise exception 'receipt original versus current mismatch';end if;
 if jsonb_array_length(public.overback_inventory_receipt_detail(rid,1)->'lots')<>0 then raise exception 'receipt paging';end if;
 if public.overback_inventory_receipt_detail('36000000-0000-4000-8000-000000000099') is not null then raise exception 'missing receipt';end if;
 begin perform public.overback_inventory_receipt_detail(rid,-1);raise exception 'invalid page accepted';exception when invalid_parameter_value then null;end;
end $test$;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000099","role":"authenticated","is_anonymous":false}',true);
do $test$ begin
 begin perform public.overback_inventory_receipt_detail('36000000-0000-4000-8000-000000000099');raise exception 'customer receipt access';exception when insufficient_privilege then null;end;
end $test$;
reset role;
set local role anon;
do $test$ begin
 begin perform public.overback_inventory_receipt_detail('36000000-0000-4000-8000-000000000099');raise exception 'anonymous receipt access';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_receipt_details;
release savepoint qa_receipt_details;
