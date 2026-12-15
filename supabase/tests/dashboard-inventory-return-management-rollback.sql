-- Isolated fixture-only qualification for deletion and policy management.
reset role;
savepoint qa_workspace_contracts;
set constraints all deferred;
insert into public.inventory_suppliers(id,name_ar,active) values ('f1120000-0000-4000-8000-000000000001','QA disposable inactive supplier',false),('f1120000-0000-4000-8000-000000000002','QA protected active supplier',true),('f1120000-0000-4000-8000-000000000003','QA protected linked supplier',false);
insert into public.purchase_receipts(id,supplier_id,supplier_reference,received_by,request_id,total_yer) values ('f1120000-0000-4000-8000-000000000004','f1120000-0000-4000-8000-000000000003','QA linked receipt','11b40000-0000-4000-8000-000000000090','f1120000-0000-4000-8000-000000000005',100);
insert into public.catalog_categories(id,name_ar,active,sort_order) values ('f1120000-0000-4000-8000-000000000006','QA workspace return category',false,9001);
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
set local role authenticated;
do $qa$ declare pid uuid; rev timestamptz; rows jsonb;begin
 begin perform public.overback_delete_unused_supplier('f1120000-0000-4000-8000-000000000002','QA protected active supplier');raise exception 'active supplier deletion accepted';exception when serialization_failure then null;end;
 begin perform public.overback_delete_unused_supplier('f1120000-0000-4000-8000-000000000001','stale name');raise exception 'stale supplier deletion accepted';exception when serialization_failure then null;end;
 begin perform public.overback_delete_unused_supplier('f1120000-0000-4000-8000-000000000003','QA protected linked supplier');raise exception 'linked supplier deletion accepted';exception when invalid_parameter_value then if sqlerrm<>'supplier_has_dependencies' then raise;end if;end;
 if public.overback_delete_unused_supplier('f1120000-0000-4000-8000-000000000001','QA disposable inactive supplier')<>'deleted' then raise exception 'unused supplier deletion failed';end if;
 pid:=public.overback_save_return_policy_guarded('category','f1120000-0000-4000-8000-000000000006',true,14,false,null);
 rows:=public.overback_return_policy_rows('category','QA workspace return category',0);
 if jsonb_array_length(rows)<>1 or rows->0->>'id'<>pid::text or rows->0->>'days'<>'14' then raise exception 'policy listing failed';end if;
 rev:=(rows->0->>'updated_at')::timestamptz;
 begin perform public.overback_save_return_policy_guarded('category','f1120000-0000-4000-8000-000000000006',true,7,false,null);raise exception 'duplicate policy overwrite accepted';exception when serialization_failure then null;end;
 if public.overback_save_return_policy_guarded('category','f1120000-0000-4000-8000-000000000006',true,7,true,rev)<>pid then raise exception 'guarded policy edit failed';end if;
 begin perform public.overback_delete_return_policy(pid,rev);raise exception 'stale policy removal accepted';exception when serialization_failure then null;end;
 rows:=public.overback_return_policy_rows('category','QA workspace return category',0);
 if rows->0->>'days'<>'7' or rows->0->>'refund_delivery'<>'true' then raise exception 'policy update missing';end if;
 if public.overback_delete_return_policy(pid,(rows->0->>'updated_at')::timestamptz)<>'deleted' then raise exception 'policy removal failed';end if;
 if jsonb_array_length(public.overback_return_policy_rows('category','QA workspace return category',0))<>0 then raise exception 'removed policy remains';end if;
end $qa$;
do $qa$ declare v uuid; rows jsonb;begin
 select variant_id into v from public.inventory_balances order by variant_id limit 1;
 if v is null then raise exception 'missing inventory qualification fixture';end if;
 rows:=public.overback_inventory_availability(array[v]);
 if jsonb_array_length(rows)<>1 or rows->0->>'variant_id'<>v::text or (rows->0->>'physical')::bigint<>(select quantity from public.inventory_balances where variant_id=v) then raise exception 'availability projection mismatch';end if;
 begin perform public.overback_inventory_availability('{}'::uuid[]);raise exception 'unbounded availability accepted';exception when invalid_parameter_value then null;end;
end $qa$;
reset role;
do $qa$begin
 if exists(select 1 from public.inventory_suppliers where id='f1120000-0000-4000-8000-000000000001') or (select count(*) from public.inventory_suppliers where id in ('f1120000-0000-4000-8000-000000000002','f1120000-0000-4000-8000-000000000003'))<>2 then raise exception 'supplier physical deletion invariant failed';end if;
 if exists(select 1 from overback_private.return_policies where category_id='f1120000-0000-4000-8000-000000000006') then raise exception 'policy row remains';end if;
end $qa$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
set local role authenticated;
do $qa$begin
 begin perform public.overback_return_policy_rows('all','',0);raise exception 'customer policy listing accepted';exception when insufficient_privilege then null;end;
 begin perform public.overback_inventory_availability(array['f1120000-0000-4000-8000-000000000006'::uuid]);raise exception 'customer availability accepted';exception when insufficient_privilege then null;end;
 begin perform public.overback_save_return_policy_guarded('category','f1120000-0000-4000-8000-000000000006',false,0,false,null);raise exception 'customer policy write accepted';exception when insufficient_privilege then null;end;
 begin perform public.overback_delete_unused_supplier('f1120000-0000-4000-8000-000000000002','QA protected active supplier');raise exception 'customer supplier deletion accepted';exception when insufficient_privilege then null;end;
end $qa$;
reset role;
set local role anon;
do $qa$begin
 begin perform public.overback_return_policy_rows('all','',0);raise exception 'anon policy listing accepted';exception when insufficient_privilege then null;end;
 begin perform public.overback_delete_unused_supplier('f1120000-0000-4000-8000-000000000002','QA protected active supplier');raise exception 'anon supplier deletion accepted';exception when insufficient_privilege then null;end;
end $qa$;
reset role;
rollback to savepoint qa_workspace_contracts;
release savepoint qa_workspace_contracts;
set constraints all immediate;
