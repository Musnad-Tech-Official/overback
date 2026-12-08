reset role;
set constraints all immediate;
savepoint qa_home_sections;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $test$ declare a uuid:=auth.uid();v uuid;c uuid;r uuid;d jsonb;begin
 select id into strict c from public.catalog_categories where active order by id limit 1;
 select id into strict r from public.pricing_regions where active order by id limit 1;
 d:=jsonb_build_object('title','QA shelf','category_id',c,'region_id',r,'in_stock_only',true,'active',false,'starts_at',null,'ends_at',null);
 v:=(public.overback_manage_home_product_sections(a,'save',1,null,d)->0->>'revision')::uuid;
 if v is null or exists(select 1 from public.home_product_sections where slot=1) then raise exception 'inactive section leaked';end if;
 begin perform public.overback_manage_home_product_sections(a,'save',1,null,d);raise exception 'stale section accepted';exception when invalid_parameter_value then null;end;
 d:=d||jsonb_build_object('active',true);
 v:=(public.overback_manage_home_product_sections(a,'save',1,v,d)->0->>'revision')::uuid;
 if not exists(select 1 from public.home_product_sections where slot=1 and revision=v) then raise exception 'active section missing';end if;
 begin perform public.overback_manage_home_product_sections(a,'remove',1,v);raise exception 'active section deletion accepted';exception when invalid_parameter_value then null;end;
 perform set_config('qa.home_section_version',v::text,true);
 perform public.overback_manage_home_product_sections(a,'save',2,null,d||jsonb_build_object('starts_at',now()+interval '1 day'));
 perform public.overback_manage_home_product_sections(a,'save',3,null,d||jsonb_build_object('ends_at',now()-interval '1 day'));
 if (select count(*) from public.home_product_sections)<>1 then raise exception 'scheduled visibility mismatch';end if;
end $test$;
reset role;
set local role anon;
do $test$ begin
 if (select count(*) from public.home_product_sections)<>1 then raise exception 'guest section read mismatch';end if;
 begin perform public.overback_manage_home_product_sections(null,'list');raise exception 'guest management';exception when insufficient_privilege then null;end;
end $test$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $test$ begin
 begin perform public.overback_manage_home_product_sections(auth.uid(),'list');raise exception 'customer management';exception when insufficient_privilege then null;end;
 begin update public.home_product_sections set title='tampered';raise exception 'direct write accepted';exception when insufficient_privilege then null;end;
end $test$;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $test$ declare a uuid:=auth.uid();v uuid:=current_setting('qa.home_section_version')::uuid;d jsonb;begin
 d:=public.overback_manage_home_product_sections(a,'list')->0;
 d:=d-array['id','revision','slot']||jsonb_build_object('active',false);
 v:=(public.overback_manage_home_product_sections(a,'save',1,v,d)->0->>'revision')::uuid;
 if exists(select 1 from public.home_product_sections) then raise exception 'disabled shelf visible';end if;
 if jsonb_array_length(public.overback_manage_home_product_sections(a,'remove',1,v))<>2 then raise exception 'shelf removal missing';end if;
end $test$;
reset role;
rollback to savepoint qa_home_sections;
release savepoint qa_home_sections;
\echo 'Home product sections schedule, visibility, stale edits and role isolation checked'
