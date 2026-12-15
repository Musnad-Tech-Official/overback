reset role;
savepoint qa_catalog_workspace;
update public.staff_memberships set role='admin',active=true where user_id='34050000-0000-4000-8000-000000000090';
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
set local role authenticated;
do $test$ declare p uuid:='34050000-0000-4000-8000-000000000020';v uuid:='34050000-0000-4000-8000-000000000030';r uuid:='34050000-0000-4000-8000-000000000001';old text;a boolean;s jsonb;cell jsonb;begin
 s:=public.overback_catalog_product_summary(array[p]);
 if jsonb_array_length(s)<>1 or s->0->>'id'<>p::text or (s->0->>'option_count')::integer<1 then raise exception 'summary mismatch';end if;
 select price_yer::text,active into strict old,a from public.catalog_prices where variant_id=v and region_id=r;
 cell:=jsonb_build_object('variant_id',v,'region_id',r,'expected',old,'expected_active',a,'price','43210');
 if public.overback_save_product_prices(p,jsonb_build_array(cell))<>1 then raise exception 'matrix update failed';end if;
 if (select price_yer from public.catalog_prices where variant_id=v and region_id=r)<>43210 then raise exception 'matrix value mismatch';end if;
 begin perform public.overback_save_product_prices(p,jsonb_build_array(cell));raise exception 'stale matrix accepted';exception when serialization_failure then null;end;
 begin perform public.overback_save_product_prices('34050000-0000-4000-8000-000000000021',jsonb_build_array(cell));raise exception 'cross product matrix accepted';exception when invalid_parameter_value then null;end;
end $test$;
reset role;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","session_id":"38000000-0000-4000-8000-000000000011","is_anonymous":false}',true);
set local role authenticated;
do $test$ begin
 begin perform public.overback_catalog_product_summary(array['34050000-0000-4000-8000-000000000020'::uuid]);raise exception 'customer stock totals leaked';exception when insufficient_privilege then null;end;
 begin perform public.overback_save_product_prices('34050000-0000-4000-8000-000000000020','[]'::jsonb);raise exception 'customer matrix accepted';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_catalog_workspace;
release savepoint qa_catalog_workspace;
\echo 'Catalog workspace summary and price matrix authorization checked'
