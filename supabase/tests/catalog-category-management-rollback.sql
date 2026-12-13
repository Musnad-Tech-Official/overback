reset role;
set constraints all immediate;
savepoint qa_category_management;
update public.staff_memberships set role='admin',active=true where user_id='34050000-0000-4000-8000-000000000090';
insert into public.catalog_categories(id,name_ar,sort_order,active) values
 ('34050000-0000-4000-8000-000000000081','QA unused category',91,false),
 ('34050000-0000-4000-8000-000000000082','QA active category',92,true),
 ('34050000-0000-4000-8000-000000000083','QA dependent category',93,false);
insert into public.catalog_products(id,category_id,name_ar,active) values ('34050000-0000-4000-8000-000000000084','34050000-0000-4000-8000-000000000083','QA dependent product',false);
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
set local role authenticated;
do $test$ declare
 u uuid:='34050000-0000-4000-8000-000000000081';a uuid:='34050000-0000-4000-8000-000000000082';d uuid:='34050000-0000-4000-8000-000000000083';before_order uuid[];after_order uuid[];n integer;reordered uuid[];
begin
 if not exists(select 1 from public.overback_category_summary(array[u,d]) s where s.id=d and s.product_count=1 and s.active_count=0 and s.has_dependencies) then raise exception 'dependent summary wrong';end if;
 if not exists(select 1 from public.overback_category_summary(array[u]) s where s.id=u and s.product_count=0 and not s.has_dependencies) then raise exception 'unused summary wrong';end if;
 begin perform public.overback_delete_unused_category(a,'QA active category',92);raise exception 'active category deleted';exception when serialization_failure then null;end;
 begin perform public.overback_delete_unused_category(u,'old name',91);raise exception 'stale delete accepted';exception when serialization_failure then null;end;
 begin perform public.overback_delete_unused_category(d,'QA dependent category',93);raise exception 'dependent category deleted';exception when invalid_parameter_value then if sqlerrm<>'category_has_dependencies' then raise;end if;end;
 if public.overback_delete_unused_category(u,'QA unused category',91)<>'deleted' then raise exception 'unused category not deleted';end if;
 if exists(select 1 from public.catalog_categories where id=u) then raise exception 'unused category remains';end if;
 select array_agg(id order by sort_order,id) into before_order from public.catalog_categories;
 select array_agg(x order by ord desc) into after_order from unnest(before_order) with ordinality as e(x,ord);
 n:=cardinality(before_order);
 if public.overback_reorder_categories(before_order,after_order)<>n then raise exception 'order result wrong';end if;
 select array_agg(id order by sort_order,id) into reordered from public.catalog_categories;
 if reordered is distinct from after_order then raise exception 'order not persisted';end if;
 if not exists(select 1 from public.catalog_categories where id=a and active) or not exists(select 1 from public.catalog_products where category_id=d) then raise exception 'order damaged category relations';end if;
 begin perform public.overback_reorder_categories(before_order,after_order);raise exception 'stale order accepted';exception when serialization_failure then null;end;
 begin perform public.overback_reorder_categories(after_order,array_fill(a,array[n]));raise exception 'duplicate order accepted';exception when invalid_parameter_value then null;end;
end $test$;
reset role;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","session_id":"38000000-0000-4000-8000-000000000011","is_anonymous":false}',true);
set local role authenticated;
do $test$ begin
 begin perform public.overback_category_summary(array['34050000-0000-4000-8000-000000000083'::uuid]);raise exception 'customer summary accepted';exception when insufficient_privilege then null;end;
 begin perform public.overback_delete_unused_category('34050000-0000-4000-8000-000000000083','QA dependent category',93);raise exception 'customer delete accepted';exception when insufficient_privilege then null;end;
 begin perform public.overback_reorder_categories(array['34050000-0000-4000-8000-000000000083'::uuid],array['34050000-0000-4000-8000-000000000083'::uuid]);raise exception 'customer reorder accepted';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_category_management;
release savepoint qa_category_management;
set constraints all deferred;
\echo 'Category usage, safe deletion, order and authorization checked'
