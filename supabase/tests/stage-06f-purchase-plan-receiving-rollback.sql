savepoint qa_purchase_receiving;
reset role;
update public.staff_memberships set role='admin' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $test$ declare s uuid;p uuid:='36000000-0000-4000-8000-000000000081'; req uuid:='36000000-0000-4000-8000-000000000082'; v uuid:='34050000-0000-4000-8000-000000000030'; receipt uuid; lines jsonb; r jsonb;begin
 select id into strict s from public.inventory_suppliers where name_ar='QA supplier';
 perform public.overback_purchase_plan_create(p,s,'QA receipt',jsonb_build_array(jsonb_build_object('variant_id',v,'quantity','5','unit_cost_yer','100.1250')));
 lines:=jsonb_build_array(jsonb_build_object('variant_id',v,'quantity','2','lot_code','QA-PO-A','expires_on',null));
 begin perform public.overback_receive_purchase_plan(p,req,'QA-PO-1',lines);raise exception 'draft receipt allowed';exception when invalid_parameter_value then null;end;
 perform public.overback_purchase_plan_decide(p,'approved','QA approve');
 receipt:=public.overback_receive_purchase_plan(p,req,'QA-PO-1',lines);
 if receipt<>public.overback_receive_purchase_plan(p,req,'QA-PO-1',lines) then raise exception 'duplicate request';end if;
 if (select total_yer from public.purchase_receipts where id=receipt)<>200.25 then raise exception 'wrong approved cost';end if;
 r:=public.overback_purchase_plan_page();
 if r->0->'lines'->0->>'received_quantity'<>'2' then raise exception 'partial progress missing';end if;
 begin perform public.overback_receive_purchase_plan(p,req,'changed',lines);raise exception 'conflicting request allowed';exception when invalid_parameter_value then null;end;
 begin perform public.overback_receive_purchase_plan(p,'36000000-0000-4000-8000-000000000083','QA-PO-OVER',jsonb_set(lines,'{0,quantity}','"4"'));raise exception 'overreceipt allowed';exception when serialization_failure then null;end;
 perform public.overback_receive_purchase_plan(p,'36000000-0000-4000-8000-000000000084','QA-PO-2',jsonb_set(lines,'{0,quantity}','"3"'));
 r:=public.overback_purchase_plan_page();
 if r->0->'lines'->0->>'received_quantity'<>'5' or r->0->>'receipt_count'<>'2' then raise exception 'full progress missing';end if;
 if (select quantity from public.inventory_balances where variant_id=v)<>18 or (select count(*) from public.purchase_receipts)<>3 then raise exception 'inventory posting mismatch';end if;
end $test$;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000099","role":"authenticated","is_anonymous":false}',true);
do $test$ begin
 begin perform public.overback_receive_purchase_plan(null,null,null,null);raise exception 'customer receipt allowed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
set local role anon;
do $test$ begin
 begin perform public.overback_receive_purchase_plan(null,null,null,null);raise exception 'anonymous receipt allowed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_purchase_receiving;
release savepoint qa_purchase_receiving;
