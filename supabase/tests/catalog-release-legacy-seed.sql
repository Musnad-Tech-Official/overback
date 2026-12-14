-- Disposable fixture: existing records must survive the exact bundle unchanged.
insert into public.catalog_categories(id,name_ar,sort_order,active)
 values('a9000000-0000-4000-8000-000000000001','QA legacy category',7,true);
insert into public.catalog_products(id,category_id,name_ar,description,active)
 values('a9000000-0000-4000-8000-000000000002','a9000000-0000-4000-8000-000000000001','QA legacy product','existing description',true);
insert into public.catalog_variants(id,product_id,sku,name_ar,active)
 values('a9000000-0000-4000-8000-000000000003','a9000000-0000-4000-8000-000000000002','QA-LEGACY-CATALOG','Existing option',true);
insert into public.pricing_regions(id,code,name_ar,active)
 values('a9000000-0000-4000-8000-000000000004','qa-legacy-catalog','QA legacy region',true);
insert into public.catalog_prices(variant_id,region_id,price_yer,active)
 values('a9000000-0000-4000-8000-000000000003','a9000000-0000-4000-8000-000000000004',12345,true);
