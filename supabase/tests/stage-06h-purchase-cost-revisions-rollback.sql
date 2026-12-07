savepoint qa_purchase_cost_revision;
reset role;
update public.staff_memberships set role='admin' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $test$ declare s uuid;p uuid:='36000000-0000-4000-8000-000000000101';v uuid:='34050000-0000-4000-8000-000000000030';rev uuid:='36000000-0000-4000-8000-000000000102';r1 uuid;r2 uuid;lines jsonb;r jsonb;begin
 select id into strict s from public.inventory_suppliers where name_ar='QA supplier';
 perform public.overback_purchase_plan_create(p,s,'QA cost',jsonb_build_array(jsonb_build_object('variant_id',v,'quantity','5','unit_cost_yer','100')));
 perform public.overback_purchase_plan_decide(p,'approved','QA approve');
 lines:=jsonb_build_array(jsonb_build_object('variant_id',v,'quantity','2','lot_code','QA-COST-A','expires_on',null));
 r1:=public.overback_receive_purchase_plan(p,'36000000-0000-4000-8000-000000000103','QA-COST-1',lines);
 if public.overback_revise_purchase_plan_cost(rev,p,v,null,'125.2500','QA price')<>rev or public.overback_revise_purchase_plan_cost(rev,p,v,null,'125.2500','QA price')<>rev then raise exception 'revision retry';end if;
 begin perform public.overback_revise_purchase_plan_cost('36000000-0000-4000-8000-000000000104',p,v,null,'130','QA stale');raise exception 'stale revision accepted';exception when serialization_failure then null;end;
 begin perform public.overback_receive_purchase_plan(p,'36000000-0000-4000-8000-000000000105','QA-COST-2',lines);raise exception 'stale receipt accepted';exception when serialization_failure then null;end;
 r2:=public.overback_receive_purchase_plan(p,'36000000-0000-4000-8000-000000000105','QA-COST-2',jsonb_set(jsonb_set(lines,'{0,quantity}','"3"'),'{0,cost_revision}',to_jsonb(rev)));
 if (select total_yer from public.purchase_receipts where id=r1)<>200 or (select total_yer from public.purchase_receipts where id=r2)<>375.75 then raise exception 'receipt history changed or wrong new cost';end if;
 if r1<>public.overback_receive_purchase_plan(p,'36000000-0000-4000-8000-000000000103','QA-COST-1',lines) then raise exception 'historical retry failed';end if;
 r:=public.overback_purchase_plan_page();
 if (r->0->>'total_yer')::numeric<>500 or (r->0->'lines'->0->>'effective_unit_cost_yer')::numeric<>125.25 or r->0->'lines'->0->>'cost_revision'<>rev::text then raise exception 'revision view mismatch';end if;
 begin perform public.overback_revise_purchase_plan_cost('36000000-0000-4000-8000-000000000106',p,v,rev,'140','QA full');raise exception 'fully received line revised';exception when serialization_failure then null;end;
end $test$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $test$ begin
 begin perform public.overback_revise_purchase_plan_cost(null,null,null,null,null,null);raise exception 'inventory revision allowed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
set local role anon;
do $test$ begin
 begin perform public.overback_revise_purchase_plan_cost(null,null,null,null,null,null);raise exception 'anonymous revision allowed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_purchase_cost_revision;
release savepoint qa_purchase_cost_revision;
