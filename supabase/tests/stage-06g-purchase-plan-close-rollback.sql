savepoint qa_purchase_close;
reset role;
update public.staff_memberships set role='admin' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $test$ declare s uuid;p uuid:='36000000-0000-4000-8000-000000000091'; req uuid:='36000000-0000-4000-8000-000000000092';v uuid:='34050000-0000-4000-8000-000000000030';receipt uuid;lines jsonb;r jsonb;begin
 select id into strict s from public.inventory_suppliers where name_ar='QA supplier';
 perform public.overback_purchase_plan_create(p,s,'QA closure',jsonb_build_array(jsonb_build_object('variant_id',v,'quantity','5','unit_cost_yer','100.1250')));
 begin perform public.overback_close_purchase_plan(p,'QA close');raise exception 'draft close accepted';exception when invalid_parameter_value then null;end;
 perform public.overback_purchase_plan_decide(p,'approved','QA approve');
 lines:=jsonb_build_array(jsonb_build_object('variant_id',v,'quantity','2','lot_code','QA-CLOSE-A','expires_on',null));
 receipt:=public.overback_receive_purchase_plan(p,req,'QA-CLOSE-1',lines);
 if public.overback_close_purchase_plan(p,'QA close')<>'closed' or public.overback_close_purchase_plan(p,'QA close')<>'closed' then raise exception 'close or retry failed';end if;
 if receipt<>public.overback_receive_purchase_plan(p,req,'QA-CLOSE-1',lines) then raise exception 'old receipt retry failed';end if;
 begin perform public.overback_close_purchase_plan(p,'changed');raise exception 'closure overwrite';exception when serialization_failure then null;end;
 begin perform public.overback_receive_purchase_plan(p,'36000000-0000-4000-8000-000000000093','QA-CLOSE-2',lines);raise exception 'closed receipt accepted';exception when serialization_failure then null;end;
 r:=public.overback_purchase_plan_page();
 if r->0->>'closure_note'<>'QA close' or r->0->>'closed_at' is null or r->0->'lines'->0->>'received_quantity'<>'2' or r->0->'lines'->0->>'quantity'<>'5' then raise exception 'closure history mismatch';end if;
 if (select quantity from public.inventory_balances where variant_id=v)<>15 or (select count(*) from public.purchase_receipts)<>2 then raise exception 'closure changed stock';end if;
end $test$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $test$ begin
 begin perform public.overback_close_purchase_plan('36000000-0000-4000-8000-000000000091','QA denied');raise exception 'inventory closure accepted';exception when insufficient_privilege then null;end;
end $test$;
reset role;
set local role anon;
do $test$ begin
 begin perform public.overback_close_purchase_plan(null,null);raise exception 'anonymous closure accepted';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_purchase_close;
release savepoint qa_purchase_close;
