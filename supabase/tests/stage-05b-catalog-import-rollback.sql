savepoint qa_catalog_import;
reset role;
update public.staff_memberships set active=true,role='admin' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $test$ declare rows jsonb:='[{"category_id":"34050000-0000-4000-8000-000000000010","name_ar":"QA import","description":"","variants":[{"name_ar":"QA variant","sku":"QA-IMPORT","barcode":null,"color_ar":"أزرق","size_ar":"M"}]}]';begin
 if public.overback_import_catalog_drafts(rows)<>1 then raise exception 'import count';end if;
 if not exists(select 1 from public.catalog_variants v join public.catalog_products p on p.id=v.product_id where v.sku='QA-IMPORT' and not v.active and not p.active and v.color_ar='أزرق' and v.size_ar='M') then raise exception 'import must be draft';end if;
 begin perform public.overback_import_catalog_drafts(rows);raise exception 'duplicate import accepted';exception when unique_violation then null;end;
 begin perform public.overback_import_catalog_drafts(replace(replace(rows::text,'QA-IMPORT','QA-IMPORT-BAD'),'"أزرق"','123')::jsonb);raise exception 'invalid attribute accepted';exception when invalid_parameter_value then null;end;
 if (select count(*) from public.catalog_products where name_ar='QA import')<>1 then raise exception 'duplicate import left product';end if;
 if exists(select 1 from public.catalog_prices p join public.catalog_variants v on v.id=p.variant_id where v.sku='QA-IMPORT') then raise exception 'import added prices';end if;
end $test$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000099","role":"authenticated","is_anonymous":false}',true);
do $test$ begin
 begin perform public.overback_import_catalog_drafts('[]');raise exception 'customer import allowed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_catalog_import;
release savepoint qa_catalog_import;
