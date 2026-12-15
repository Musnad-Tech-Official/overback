reset role;
savepoint qa_custom_correction;
update public.staff_memberships set role='admin',active=true where user_id='34050000-0000-4000-8000-000000000090';
insert into public.catalog_products(id,category_id,name_ar,active) values
 ('34050000-0000-4000-8000-000000000082','34050000-0000-4000-8000-000000000010','QA correction',false),
 ('34050000-0000-4000-8000-000000000083','34050000-0000-4000-8000-000000000010','QA correction historical',false);
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
set local role authenticated;
do $test$ declare
 p uuid:='34050000-0000-4000-8000-000000000082';h uuid:='34050000-0000-4000-8000-000000000083';v uuid;w uuid;s text;
 a jsonb:='[{"name":"النكهة","value":"فراولة"}]';b jsonb:='[{"name":"النكهة","value":"شوكولاتة"}]';c jsonb:='[{"name":"النكهة","value":"فانيلا"}]';
begin
 perform public.overback_generate_custom_product_options(p,jsonb_build_array(a,b));
 select id,sku into v,s from public.catalog_variants where product_id=p and custom_attributes=a;
 if public.overback_correct_custom_option(p,v,a,c)<>'corrected' then raise exception 'correction failed';end if;
 if not exists(select 1 from public.catalog_variants where id=v and sku=s and name_ar='النكهة: فانيلا' and custom_attributes=c and active) then raise exception 'identity changed';end if;
 if public.overback_correct_custom_option(p,v,c,c)<>'unchanged' then raise exception 'no-op failed';end if;
 begin perform public.overback_correct_custom_option(p,v,a,b);raise exception 'stale accepted';exception when serialization_failure then null;end;
 begin perform public.overback_correct_custom_option(p,v,c,b);raise exception 'duplicate accepted';exception when unique_violation then null;end;
 begin perform public.overback_correct_custom_option(p,v,c,'[{"name":"الوزن","value":"500g"}]');raise exception 'changed axis accepted';exception when invalid_parameter_value then null;end;
 begin update public.catalog_variants set name_ar='wrong' where id=v;raise exception 'legacy name bypass accepted';exception when invalid_parameter_value then null;end;
 insert into public.catalog_prices(variant_id,region_id,price_yer,active) values(v,'34050000-0000-4000-8000-000000000001',100,true);
 begin perform public.overback_correct_custom_option(p,v,c,a);raise exception 'priced variant changed';exception when invalid_parameter_value then null;end;
 perform public.overback_generate_custom_product_options(h,jsonb_build_array(a,b));
 select id into w from public.catalog_variants where product_id=h and custom_attributes=a;
 insert into public.catalog_prices(variant_id,region_id,price_yer,active) values(w,'34050000-0000-4000-8000-000000000001',100,true);
 perform public.overback_product_lifecycle(h,'publish',false,null);
 perform public.overback_product_lifecycle(h,'unpublish',true,null);
 select id into w from public.catalog_variants where product_id=h and custom_attributes=b;
 begin perform public.overback_correct_custom_option(h,w,b,c);raise exception 'published history changed';exception when invalid_parameter_value then null;end;
end $test$;
reset role;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","session_id":"38000000-0000-4000-8000-000000000011","is_anonymous":false}',true);
set local role authenticated;
do $test$ begin
 begin perform public.overback_correct_custom_option('34050000-0000-4000-8000-000000000082','34050000-0000-4000-8000-000000000083','[]','[]');raise exception 'customer correction accepted';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_custom_correction;
release savepoint qa_custom_correction;
\echo 'Custom option correction, identity, stale, price/history and authorization checked'
