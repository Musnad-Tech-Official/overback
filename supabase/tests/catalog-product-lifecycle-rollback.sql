-- Isolated publication, archive, restore and safe deletion checks.
reset role;
set constraints all immediate;
savepoint qa_product_lifecycle;
update public.staff_memberships set role='admin',active=true where user_id='34050000-0000-4000-8000-000000000090';
insert into public.catalog_products(id,category_id,name_ar,active) values
 ('34050000-0000-4000-8000-000000000081','34050000-0000-4000-8000-000000000010','QA draft delete',false);
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
set local role authenticated;
do $test$ declare p uuid:='34050000-0000-4000-8000-000000000020';d uuid:='34050000-0000-4000-8000-000000000081';a timestamptz;begin
 begin perform public.overback_product_lifecycle(d,'publish',false,null);raise exception 'empty product published';exception when invalid_parameter_value then if sqlerrm<>'product_not_ready' then raise;end if;end;
 if public.overback_product_lifecycle(p,'unpublish',true,null)<>'unpublished' then raise exception 'unpublish failed';end if;
 begin perform public.overback_product_lifecycle(p,'delete',false,null);raise exception 'dependent product deleted';exception when invalid_parameter_value then if sqlerrm<>'product_has_dependencies' then raise;end if;end;
 begin perform public.overback_product_lifecycle(p,'publish',true,null);raise exception 'stale action accepted';exception when serialization_failure then null;end;
 if public.overback_product_lifecycle(p,'archive',false,null)<>'archived' then raise exception 'archive failed';end if;
 select archived_at into a from public.catalog_products where id=p;
 if a is null then raise exception 'archive timestamp missing';end if;
 begin update public.catalog_products set active=true where id=p;raise exception 'archived product republished directly';exception when check_violation then null;end;
 perform set_config('qa.product_archive',a::text,true);
 if public.overback_product_lifecycle(d,'delete',false,null) is distinct from 'deleted' then raise exception 'draft deletion RPC failed';end if;
 if exists(select 1 from public.catalog_products where id=d) then raise exception 'draft deletion did not remove row';end if;
end $test$;
reset role;
set local role anon;
do $test$ begin
 if exists(select 1 from public.catalog_offers where product_id='34050000-0000-4000-8000-000000000020') then raise exception 'archived product exposed';end if;
 begin perform public.overback_product_lifecycle('34050000-0000-4000-8000-000000000020','restore',false,null);raise exception 'anon action accepted';exception when insufficient_privilege then null;end;
end $test$;
reset role;
set local role authenticated;
do $test$ declare p uuid:='34050000-0000-4000-8000-000000000020';begin
 if public.overback_product_lifecycle(p,'restore',false,current_setting('qa.product_archive')::timestamptz)<>'restored' then raise exception 'restore failed';end if;
 if not exists(select 1 from public.catalog_products where id=p and not active and archived_at is null) then raise exception 'restore automatically published';end if;
 if public.overback_product_lifecycle(p,'publish',false,null)<>'published' then raise exception 'publish failed';end if;
end $test$;
reset role;
set local role anon;
do $test$ begin
 if not exists(select 1 from public.catalog_offers where product_id='34050000-0000-4000-8000-000000000020' and currency_code='YER') then raise exception 'restored product not published';end if;
end $test$;
reset role;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
set local role authenticated;
do $test$ begin
 begin perform public.overback_product_lifecycle('34050000-0000-4000-8000-000000000020','archive',true,null);raise exception 'customer archive accepted';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_product_lifecycle;
release savepoint qa_product_lifecycle;
set constraints all deferred;
\echo 'Product lifecycle publication and isolation checked'
