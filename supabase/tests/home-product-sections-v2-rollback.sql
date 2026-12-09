reset role;
set constraints all immediate;
savepoint qa_home_sections_v2;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $test$ declare a uuid:=auth.uid();p uuid;d jsonb;v uuid;begin
 select id into strict p from public.catalog_products where active order by id limit 1;
 d:=jsonb_build_object('title','QA curated','category_id',null,'region_id',null,'in_stock_only',true,'active',true,'starts_at',null,'ends_at',null,'source_kind','manual','layout','rail','item_limit',3,'subtitle','QA subtitle','product_ids',jsonb_build_array(p));
 perform public.overback_manage_home_product_sections(a,'save',1,null,d);
 select revision into strict v from public.home_product_sections where slot=1 and source_kind='manual' and product_ids=array[p] and layout='rail' and item_limit=3;
 begin perform public.overback_manage_home_product_sections(a,'save',1,v,d||jsonb_build_object('product_ids',jsonb_build_array(p,p)));raise exception 'duplicate curated product accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_manage_home_product_sections(a,'save',1,v,d||jsonb_build_object('source_kind','new'));raise exception 'automatic source accepted manual IDs';exception when invalid_parameter_value then null;end;
 perform public.overback_manage_home_product_sections(a,'save',2,null,d||jsonb_build_object('source_kind','new','product_ids','[]'::jsonb,'active',false));
 if exists(select 1 from public.home_product_sections where slot=2) then raise exception 'draft auto shelf visible';end if;
end $test$;
reset role;
set local role anon;
do $test$ begin
 if not exists(select 1 from public.home_product_sections where slot=1 and source_kind='manual') or exists(select 1 from public.home_product_sections where slot=2) then raise exception 'extended visibility failed';end if;
 begin perform public.overback_manage_home_product_sections(null,'list');raise exception 'guest management accepted';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_home_sections_v2;
release savepoint qa_home_sections_v2;
\echo 'Extended home sections source, curated IDs, layout, validation and visibility checked'
