-- Run only in an isolated test transaction after stage-04-05 candidate SQL.
-- These fixtures are fictional. End the outer transaction with ROLLBACK.
insert into public.pricing_regions(id,code,name_ar,active) values
 ('34050000-0000-4000-8000-000000000001','qa_a','QA أ',true),
 ('34050000-0000-4000-8000-000000000002','qa_b','QA ب',false);
insert into public.catalog_categories(id,name_ar,active) values
 ('34050000-0000-4000-8000-000000000010','QA تصنيف',true),
 ('34050000-0000-4000-8000-000000000011','QA مخفي',false);
insert into public.catalog_products(id,category_id,name_ar,active) values
 ('34050000-0000-4000-8000-000000000020','34050000-0000-4000-8000-000000000010','QA منتج',true),
 ('34050000-0000-4000-8000-000000000021','34050000-0000-4000-8000-000000000011','QA منتج مخفي',true);
insert into public.catalog_variants(id,product_id,sku,name_ar,active) values
 ('34050000-0000-4000-8000-000000000030','34050000-0000-4000-8000-000000000020','QA-001','عادي',true),
 ('34050000-0000-4000-8000-000000000031','34050000-0000-4000-8000-000000000021','QA-002','عادي',true);
insert into public.catalog_prices(variant_id,region_id,price_yer,active) values
 ('34050000-0000-4000-8000-000000000030','34050000-0000-4000-8000-000000000001',12500,true),
 ('34050000-0000-4000-8000-000000000030','34050000-0000-4000-8000-000000000002',19000,true),
 ('34050000-0000-4000-8000-000000000031','34050000-0000-4000-8000-000000000001',5000,true);
set local role anon;
do $test$ begin
 if (select count(*) from public.catalog_offers where variant_id::text like '34050000-%')<>1 then raise exception 'publication or region isolation failed';end if;
 if (select display_price from public.catalog_offers where variant_id='34050000-0000-4000-8000-000000000030') is distinct from '12500' then raise exception 'wrong base quote';end if;
 begin update public.catalog_prices set price_yer=1;raise exception 'anon write allowed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000099","role":"authenticated","is_anonymous":false}',true);
do $test$ begin
 if (select count(*) from public.catalog_offers where variant_id::text like '34050000-%')<>1 then raise exception 'customer visibility failed';end if;
 begin insert into public.catalog_categories(name_ar,active) values('QA illicit',true);raise exception 'customer insert allowed';exception when insufficient_privilege then null;end;
 update public.catalog_prices set price_yer=1 where variant_id='34050000-0000-4000-8000-000000000030';
 if found then raise exception 'customer price update allowed';end if;
 begin perform public.overback_update_regional_prices('34050000-0000-4000-8000-000000000001','[{"variant_id":"34050000-0000-4000-8000-000000000030","expected":"12500","price":"1"}]');raise exception 'customer bulk update allowed';exception when insufficient_privilege then null;end;
end $test$;
reset role;


-- Positive staff access uses a local-only confirmed user/session, with no remote Auth users.
insert into auth.users(id,email,email_confirmed_at,is_anonymous)
 values('34050000-0000-4000-8000-000000000090','catalog-qa@example.invalid',now(),false);
insert into auth.sessions(id,user_id)
 values('34050000-0000-4000-8000-000000000091','34050000-0000-4000-8000-000000000090');
insert into public.staff_memberships(user_id,role,active)
 values('34050000-0000-4000-8000-000000000090','admin',true);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $test$ begin
 if not overback_private.catalog_manager() then raise exception 'confirmed active admin denied';end if;
 if public.overback_update_regional_prices('34050000-0000-4000-8000-000000000001','[{"variant_id":"34050000-0000-4000-8000-000000000030","expected":"12500","price":"12600"}]')<>1 then raise exception 'bulk price count mismatch';end if;
 begin perform public.overback_update_regional_prices('34050000-0000-4000-8000-000000000001','[{"variant_id":"34050000-0000-4000-8000-000000000030","expected":"12600","price":"12700"},{"variant_id":"34050000-0000-4000-8000-000000000031","expected":"999","price":"1000"}]');raise exception 'stale batch accepted';exception when serialization_failure then null;end;
 if (select price_yer from public.catalog_prices where variant_id='34050000-0000-4000-8000-000000000030' and region_id='34050000-0000-4000-8000-000000000001')<>12600 then raise exception 'bulk conflict did not roll back';end if;
 perform public.overback_update_regional_prices('34050000-0000-4000-8000-000000000001','[{"variant_id":"34050000-0000-4000-8000-000000000030","expected":"12600","price":"12500"}]');

 update public.currencies set enabled=true where code='SAR';
 if not found then raise exception 'currency enable denied';end if;
 insert into public.current_exchange_rates(region_id,currency_code,yer_per_unit)
 values('34050000-0000-4000-8000-000000000001','SAR',100);
 if (select display_price from public.catalog_offers where variant_id='34050000-0000-4000-8000-000000000030' and currency_code='SAR') is distinct from '125.00' then raise exception 'wrong FX quote';end if;
 update public.current_exchange_rates set yer_per_unit=125 where region_id='34050000-0000-4000-8000-000000000001' and currency_code='SAR';
 if (select display_price from public.catalog_offers where variant_id='34050000-0000-4000-8000-000000000030' and currency_code='SAR') is distinct from '100.00' then raise exception 'wrong revised quote';end if;
 begin perform count(*) from overback_private.exchange_rate_history;raise exception 'direct historical rate access allowed';exception when insufficient_privilege then null;end;
 begin delete from public.catalog_products where id='34050000-0000-4000-8000-000000000020';raise exception 'hard delete allowed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
do $test$ begin
 if (select count(*) from overback_private.exchange_rate_history where region_id='34050000-0000-4000-8000-000000000001' and currency_code='SAR')<>2 then raise exception 'rate history not append-only';end if;
end $test$;
update public.staff_memberships set active=false where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $test$ begin
 if overback_private.catalog_manager() then raise exception 'disabled membership retained access';end if;
 update public.catalog_prices set price_yer=2 where variant_id='34050000-0000-4000-8000-000000000030';
 if found then raise exception 'disabled admin price update allowed';end if;
end $test$;
reset role;
