savepoint qa_attributes;
reset role;
update public.staff_memberships set active=true,role='admin' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $test$ begin
 update public.catalog_variants set color_ar='أزرق',size_ar='M' where id='34050000-0000-4000-8000-000000000030';
 if not found then raise exception 'attribute update unavailable';end if;
 begin update public.catalog_variants set color_ar=' ' where id='34050000-0000-4000-8000-000000000030';raise exception 'empty attribute accepted';exception when check_violation then null;end;
end $test$;
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
do $test$ begin
 if not exists(select 1 from public.catalog_offers_with_attributes where variant_id='34050000-0000-4000-8000-000000000030' and color_ar='أزرق' and size_ar='M' and in_stock=false) then raise exception 'filtered offer missing';end if;
 if exists(select 1 from public.catalog_offers_with_attributes where variant_id='34050000-0000-4000-8000-000000000030' and color_ar='أزرق' and size_ar='XL') then raise exception 'attribute mismatch';end if;
 if not (public.overback_catalog_attribute_choices('34050000-0000-4000-8000-000000000001','YER')->'color' ? 'أزرق') then raise exception 'facet missing public color';end if;
 if not (public.overback_catalog_attribute_choices('34050000-0000-4000-8000-000000000001','YER',p_in_stock=>true)->'color' = '[]'::jsonb) then raise exception 'unavailable stock facet leak';end if;
 if (select color_ar from public.catalog_variants where id='34050000-0000-4000-8000-000000000030') is distinct from 'أزرق' then raise exception 'public attribute missing';end if;
 begin update public.catalog_variants set color_ar='red' where id='34050000-0000-4000-8000-000000000030';raise exception 'anon attribute edit';exception when insufficient_privilege then null;end;
end $test$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000099","role":"authenticated","is_anonymous":false}',true);
do $test$ begin
 update public.catalog_variants set size_ar='XL' where id='34050000-0000-4000-8000-000000000030';
 if found then raise exception 'customer attribute edit';end if;
end $test$;
reset role;
rollback to savepoint qa_attributes;
release savepoint qa_attributes;
