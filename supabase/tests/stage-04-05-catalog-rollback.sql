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
end $test$;
reset role;
