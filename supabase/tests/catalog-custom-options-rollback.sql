reset role;
savepoint qa_custom_options;
update public.staff_memberships set role='admin',active=true where user_id='34050000-0000-4000-8000-000000000090';
insert into public.catalog_products(id,category_id,name_ar,active) values
 ('34050000-0000-4000-8000-000000000082','34050000-0000-4000-8000-000000000010','QA custom',false),
 ('34050000-0000-4000-8000-000000000083','34050000-0000-4000-8000-000000000010','QA duplicate',false);
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
set local role authenticated;
do $test$ declare p uuid:='34050000-0000-4000-8000-000000000082';d uuid:='34050000-0000-4000-8000-000000000083';a jsonb:='[{"name":"النكهة","value":"فراولة"},{"name":"الوزن","value":"500g"}]';b jsonb:='[{"name":"النكهة","value":"شوكولاتة"},{"name":"الوزن","value":"500g"}]';begin
 if public.overback_generate_custom_product_options(p,jsonb_build_array(a,b))<>2 then raise exception 'custom generation failed';end if;
 if (select count(*) from public.catalog_variants where product_id=p and custom_attributes is not null)<>2 then raise exception 'custom attributes missing';end if;
 begin perform public.overback_generate_custom_product_options(d,jsonb_build_array(a,a));raise exception 'duplicate accepted';exception when unique_violation then null;end;
 if exists(select 1 from public.catalog_variants where product_id=d) then raise exception 'batch was not atomic';end if;
 begin perform public.overback_generate_product_options(p,false,'[{"color_ar":"red","size_ar":null,"capacity_ar":null,"material_ar":null}]');raise exception 'mixed family accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_generate_custom_product_options(p,jsonb_build_array(a));raise exception 'duplicate existing combination accepted';exception when unique_violation then null;end;
 if public.overback_generate_custom_product_options(p,'[[{"name":"النكهة","value":"فراولة"},{"name":"الوزن","value":"1kg"}]]')<>1 then raise exception 'extension failed';end if;
 if (select count(*) from public.catalog_variants where product_id=p)<>3 then raise exception 'extension lost existing variants';end if;
 begin perform public.overback_generate_custom_product_options(p,'[[{"name":"تغليف","value":"صندوق"}]]');raise exception 'changed axes accepted';exception when invalid_parameter_value then null;end;
end $test$;
reset role;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","session_id":"38000000-0000-4000-8000-000000000011","is_anonymous":false}',true);
set local role authenticated;
do $test$ begin
 begin perform public.overback_generate_custom_product_options('34050000-0000-4000-8000-000000000083','[[{"name":"النكهة","value":"فراولة"}]]');raise exception 'customer generated options';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_custom_options;
release savepoint qa_custom_options;
\echo 'Custom option persistence, duplicate rollback, family guard and permissions checked'
