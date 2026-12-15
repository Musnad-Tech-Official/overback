reset role;
savepoint qa_option_cleanup;
update public.staff_memberships set role='admin',active=true where user_id='34050000-0000-4000-8000-000000000090';
insert into public.catalog_products(id,category_id,name_ar,active) values
 ('34050000-0000-4000-8000-000000000084','34050000-0000-4000-8000-000000000010','QA cleanup draft',false),
 ('34050000-0000-4000-8000-000000000085','34050000-0000-4000-8000-000000000010','QA published history',false),
 ('34050000-0000-4000-8000-000000000088','34050000-0000-4000-8000-000000000010','QA full draft delete',false);
insert into public.catalog_variants(id,product_id,sku,name_ar,active) values
 ('34050000-0000-4000-8000-000000000086','34050000-0000-4000-8000-000000000084','QA-CLEANUP-86','قياسي',true),
 ('34050000-0000-4000-8000-000000000087','34050000-0000-4000-8000-000000000085','QA-CLEANUP-87','قياسي',true),
 ('34050000-0000-4000-8000-000000000089','34050000-0000-4000-8000-000000000088','QA-CLEANUP-89','قياسي',true);
insert into public.catalog_prices(variant_id,region_id,price_yer,active) values
 ('34050000-0000-4000-8000-000000000086','34050000-0000-4000-8000-000000000001',100,true),
 ('34050000-0000-4000-8000-000000000087','34050000-0000-4000-8000-000000000001',100,true),
 ('34050000-0000-4000-8000-000000000089','34050000-0000-4000-8000-000000000001',200,true);
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
set local role authenticated;
do $test$ declare p uuid:='34050000-0000-4000-8000-000000000084';h uuid:='34050000-0000-4000-8000-000000000085';v uuid:='34050000-0000-4000-8000-000000000086';w uuid:='34050000-0000-4000-8000-000000000087';r uuid:='34050000-0000-4000-8000-000000000001';begin
 if public.overback_catalog_option_lifecycle(p,v,null,'toggle',true,null)<>'disabled' then raise exception 'disable failed';end if;
 if public.overback_catalog_option_lifecycle(p,v,null,'toggle',false,null)<>'enabled' then raise exception 'restore failed';end if;
 perform public.overback_catalog_option_lifecycle(p,v,null,'toggle',true,null);
 begin perform public.overback_catalog_option_lifecycle(p,v,null,'delete',false,null);raise exception 'option with price deleted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_catalog_option_lifecycle(p,v,r,'toggle',true,'99');raise exception 'stale price accepted';exception when serialization_failure then null;end;
 if public.overback_catalog_option_lifecycle(p,v,r,'toggle',true,'100')<>'disabled' then raise exception 'price disable failed';end if;
 if public.overback_catalog_option_lifecycle(p,v,r,'delete',false,'100')<>'deleted' then raise exception 'price cleanup failed';end if;
 if exists(select 1 from public.catalog_prices where variant_id=v) then raise exception 'price remains';end if;
 if public.overback_catalog_option_lifecycle(p,v,null,'delete',false,null)<>'deleted' then raise exception 'option cleanup failed';end if;
 if exists(select 1 from public.catalog_variants where id=v) then raise exception 'option remains';end if;
 begin perform public.overback_catalog_option_lifecycle(p,w,null,'toggle',true,null);raise exception 'cross product option accepted';exception when serialization_failure then null;end;
 perform public.overback_product_lifecycle(h,'publish',false,null);
 perform public.overback_product_lifecycle(h,'unpublish',true,null);
 perform public.overback_catalog_option_lifecycle(h,w,null,'toggle',true,null);
 perform public.overback_catalog_option_lifecycle(h,w,r,'toggle',true,'100');
 begin perform public.overback_catalog_option_lifecycle(h,w,r,'delete',false,'100');raise exception 'historical price deleted';exception when invalid_parameter_value then null;end;
 if (select cleanup_eligible from public.catalog_products where id=h) then raise exception 'publication marker reset';end if;
 begin perform public.overback_delete_unused_product_draft(h,false,null);raise exception 'historical product cleanup accepted';exception when invalid_parameter_value then null;end;
 if not exists(select 1 from public.catalog_prices where variant_id=w) then raise exception 'historical price disappeared';end if;
 if public.overback_delete_unused_product_draft('34050000-0000-4000-8000-000000000088',false,null) is distinct from 'deleted' then raise exception 'full draft cleanup failed';end if;
 if exists(select 1 from public.catalog_products where id='34050000-0000-4000-8000-000000000088') or exists(select 1 from public.catalog_variants where id='34050000-0000-4000-8000-000000000089') or exists(select 1 from public.catalog_prices where variant_id='34050000-0000-4000-8000-000000000089') then raise exception 'draft cleanup left records';end if;
end $test$;
reset role;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","session_id":"38000000-0000-4000-8000-000000000011","is_anonymous":false}',true);
set local role authenticated;
do $test$ begin
 begin perform public.overback_delete_unused_product_draft('34050000-0000-4000-8000-000000000085',false,null);raise exception 'customer draft deletion accepted';exception when insufficient_privilege then null;end;
 begin perform public.overback_catalog_option_lifecycle('34050000-0000-4000-8000-000000000085','34050000-0000-4000-8000-000000000087',null,'toggle',false,null);raise exception 'customer option change accepted';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_option_cleanup;
release savepoint qa_option_cleanup;
\echo 'Option/price lifecycle, publication history, stale and authorization checked'
