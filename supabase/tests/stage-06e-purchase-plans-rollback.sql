
savepoint qa_purchase_plans;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $test$ declare s uuid; p uuid:='36000000-0000-4000-8000-000000000071'; lines jsonb; r jsonb;begin
 select id into strict s from public.inventory_suppliers where name_ar='QA supplier';
 lines:=jsonb_build_array(jsonb_build_object('variant_id','34050000-0000-4000-8000-000000000030','quantity','12','unit_cost_yer','100.1250'));
 if public.overback_purchase_plan_create(p,s,'QA',lines)<>p or public.overback_purchase_plan_create(p,s,'QA',lines)<>p then raise exception 'plan identity';end if;
 r:=public.overback_purchase_plan_page();
 if jsonb_array_length(r)<>1 or r->0->>'status'<>'draft' or (r->0->>'total_yer')::numeric<>1201.5 then raise exception 'plan amount or retry';end if;
 begin perform public.overback_purchase_plan_create(p,s,'changed',lines);raise exception 'request conflict accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_purchase_plan_decide(p,'approved','QA approve');raise exception 'inventory approval accepted';exception when insufficient_privilege then null;end;
 if (select quantity from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030')<>13 or (select count(*) from public.purchase_receipts)<>1 then raise exception 'plan posted inventory';end if;
end $test$;
reset role;
update public.staff_memberships set role='admin' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $test$ declare p uuid:='36000000-0000-4000-8000-000000000071';begin
 if public.overback_purchase_plan_decide(p,'approved','QA approve')<>'approved' then raise exception 'approval failed';end if;
 if public.overback_purchase_plan_decide(p,'approved','QA approve')<>'approved' then raise exception 'approval retry failed';end if;
 begin perform public.overback_purchase_plan_decide(p,'cancelled','QA cancel');raise exception 'terminal transition accepted';exception when serialization_failure then null;end;
 if (select count(*) from public.purchase_receipts)<>1 then raise exception 'approval posted receipt';end if;
end $test$;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000099","role":"authenticated","is_anonymous":false}',true);
do $test$ begin
 begin perform public.overback_purchase_plan_page();raise exception 'customer plan access';exception when insufficient_privilege then null;end;
end $test$;
reset role;
set local role anon;
do $test$ begin
 begin perform public.overback_purchase_plan_page();raise exception 'anon plan access';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_purchase_plans;
release savepoint qa_purchase_plans;
