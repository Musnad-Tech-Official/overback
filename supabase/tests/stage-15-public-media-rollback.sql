set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
insert into storage.objects(bucket_id,name) values ('catalog-media','products/00000000-0000-4000-8000-000000000001.webp');
update public.catalog_categories set image_url='https://example.invalid/category.webp' where id='34050000-0000-4000-8000-000000000010';
do $$begin
 begin insert into storage.objects(bucket_id,name) values ('catalog-media','products/evil.svg');raise exception 'invalid media accepted';exception when insufficient_privilege then null;end;
 if exists(select 1 from storage.objects where bucket_id='catalog-media') then raise exception 'staff listing exposed';end if;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$begin
 begin insert into storage.objects(bucket_id,name) values ('catalog-media','products/00000000-0000-4000-8000-000000000002.webp');raise exception 'customer upload accepted';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role anon;
do $$begin
 begin insert into storage.objects(bucket_id,name) values ('catalog-media','products/00000000-0000-4000-8000-000000000003.webp');raise exception 'guest upload accepted';exception when insufficient_privilege then null;end;
 if exists(select 1 from storage.objects where bucket_id='catalog-media') then raise exception 'guest listing exposed';end if;
end$$;
reset role;
