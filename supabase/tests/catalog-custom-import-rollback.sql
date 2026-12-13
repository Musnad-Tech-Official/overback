reset role;
savepoint qa_custom_import;
update public.staff_memberships set role='admin',active=true where user_id='34050000-0000-4000-8000-000000000090';
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
set local role authenticated;
do $test$ declare
 a jsonb:='{"name_ar":"النكهة: فراولة","sku":"QA-CUSTOM-IMPORT-A","barcode":"QACI-001","custom_attributes":[{"name":"النكهة","value":"فراولة"}]}';
 b jsonb:='{"name_ar":"النكهة: شوكولاتة","sku":"QA-CUSTOM-IMPORT-B","barcode":null,"custom_attributes":[{"name":"النكهة","value":"شوكولاتة"}]}';
 base jsonb:='{"category_id":"34050000-0000-4000-8000-000000000010","name_ar":"QA custom import","description":""}';
 legacy jsonb:='{"name_ar":"قياسي","sku":"QA-CUSTOM-IMPORT-LEGACY","barcode":null}';
 p uuid;
begin
 if public.overback_import_catalog_drafts_v2(jsonb_build_array(base||jsonb_build_object('variants',jsonb_build_array(a,b)),base||jsonb_build_object('name_ar','QA legacy import v2','variants',jsonb_build_array(legacy))))<>3 then raise exception 'mixed product import count';end if;
 select id into p from public.catalog_products where name_ar='QA custom import' and not active;
 if p is null or (select count(*) from public.catalog_variants where product_id=p and not active and custom_attributes is not null)<>2 then raise exception 'draft import missing';end if;
 if not exists(select 1 from public.catalog_variants where product_id=p and sku='QA-CUSTOM-IMPORT-A' and barcode='QACI-001' and custom_attributes=a->'custom_attributes') then raise exception 'custom import identity lost';end if;
 if not exists(select 1 from public.catalog_variants where sku='QA-CUSTOM-IMPORT-LEGACY' and not active and custom_attributes is null) then raise exception 'legacy compatibility failed';end if;
 begin
  perform public.overback_import_catalog_drafts_v2(jsonb_build_array(base||jsonb_build_object('name_ar','QA import must rollback','variants',jsonb_build_array(b||jsonb_build_object('sku','QA-CUSTOM-ROLLBACK'))),base||jsonb_build_object('variants',jsonb_build_array(a))));
  raise exception 'duplicate SKU accepted';
 exception when unique_violation then null;end;
 if exists(select 1 from public.catalog_products where name_ar='QA import must rollback') or exists(select 1 from public.catalog_variants where sku='QA-CUSTOM-ROLLBACK') then raise exception 'import partial commit';end if;
 begin perform public.overback_import_catalog_drafts_v2(jsonb_build_array(base||jsonb_build_object('variants',jsonb_build_array(a,legacy))));raise exception 'mixed family accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_import_catalog_drafts_v2(jsonb_build_array(base||jsonb_build_object('variants',jsonb_build_array(a,a||jsonb_build_object('sku','QA-CUSTOM-OTHER','barcode',null)))));raise exception 'duplicate combination accepted';exception when unique_violation then null;end;
end $test$;
reset role;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","session_id":"38000000-0000-4000-8000-000000000011","is_anonymous":false}',true);
set local role authenticated;
do $test$ begin
 begin perform public.overback_import_catalog_drafts_v2('[]');raise exception 'customer import accepted';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_custom_import;
release savepoint qa_custom_import;
\echo 'Custom import persistence, mixed-family denial, rollback and authorization checked'
