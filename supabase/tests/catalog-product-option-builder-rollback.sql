-- Existing data and catalog offers are not rewritten.
reset role;
savepoint qa_product_builder;
update public.staff_memberships set role='admin',active=true where user_id='34050000-0000-4000-8000-000000000090';
insert into public.catalog_products(id,category_id,name_ar,active) values
 ('34050000-0000-4000-8000-000000000082','34050000-0000-4000-8000-000000000010','QA simple',false),
 ('34050000-0000-4000-8000-000000000083','34050000-0000-4000-8000-000000000010','QA multi',false);
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
set local role authenticated;
do $test$ declare p uuid:='34050000-0000-4000-8000-000000000082';m uuid:='34050000-0000-4000-8000-000000000083';a jsonb:='{"color_ar":"أسود","size_ar":"M","capacity_ar":null,"material_ar":null}';b jsonb:='{"color_ar":"أبيض","size_ar":"L","capacity_ar":null,"material_ar":null}';c jsonb:='{"color_ar":"أزرق","size_ar":"S","capacity_ar":null,"material_ar":null}';begin
 if public.overback_generate_product_options(p,true,'[]')<>1 then raise exception 'simple generation failed';end if;
 if (select count(*) from public.catalog_variants where product_id=p and name_ar='قياسي' and active)<>1 then raise exception 'simple record missing';end if;
 begin perform public.overback_generate_product_options(p,true,'[]');raise exception 'duplicate simple option';exception when invalid_parameter_value then null;end;
 if public.overback_generate_product_options(m,false,jsonb_build_array(a,b))<>2 then raise exception 'multi generation failed';end if;
 begin perform public.overback_generate_product_options(m,false,jsonb_build_array(c,a));raise exception 'duplicate combination accepted';exception when unique_violation then null;end;
 if (select count(*) from public.catalog_variants where product_id=m)<>2 then raise exception 'duplicate batch not atomic';end if;
 begin update public.catalog_variants set color_ar='أسود',size_ar='m' where product_id=m and color_ar='أبيض';raise exception 'duplicate edit accepted';exception when unique_violation then null;end;
end $test$;
reset role;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","session_id":"38000000-0000-4000-8000-000000000011","is_anonymous":false}',true);
set local role authenticated;
do $test$ begin
 begin perform public.overback_generate_product_options('34050000-0000-4000-8000-000000000082',true,'[]');raise exception 'customer generated options';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_product_builder;
release savepoint qa_product_builder;
\echo 'Simple and structured option generation, duplicate rollback and permissions checked'
