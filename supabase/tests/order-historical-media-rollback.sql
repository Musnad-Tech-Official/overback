-- Disposable test: SQL metadata only, not real Storage bytes.
reset role;
set constraints all immediate;
savepoint qa_order_media;
set constraints all deferred;
insert into overback_private.order_media_config(public_origin) values('https://qa.invalid');
insert into storage.objects(bucket_id,name) values('catalog-media','products/34050000-0000-4000-8000-000000000030.webp');
update public.catalog_products set image_url='https://qa.invalid/storage/v1/object/public/catalog-media/products/34050000-0000-4000-8000-000000000030.webp'
where id=(select product_id from public.catalog_variants where id='34050000-0000-4000-8000-000000000030');
do $$begin
 if exists(select 1 from public.customer_order_lines where historical_image_path is not null) then raise exception 'legacy images incorrectly backfilled';end if;
end$$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
set local role authenticated;
do $$declare a uuid;q jsonb;h uuid;o uuid;ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 select id into strict a from public.customer_addresses where active;
 q:=public.overback_checkout_quote(a,'SAR',ls);
 h:=(public.overback_reserve_checkout(gen_random_uuid(),a,'SAR',ls,q)->>'hold_id')::uuid;
 o:=public.overback_place_cod_order(h);
 if not exists(select 1 from public.customer_order_lines where order_id=o and historical_image_path='products/34050000-0000-4000-8000-000000000030.webp') then raise exception 'historical snapshot absent';end if;
 perform set_config('qa.image_order',o::text,true);
end$$;
reset role;
update public.catalog_products set image_url='https://external.invalid/storage/v1/object/public/catalog-media/products/34050000-0000-4000-8000-000000000030.webp'
where id=(select product_id from public.catalog_variants where id='34050000-0000-4000-8000-000000000030');
do $$declare o uuid:=current_setting('qa.image_order')::uuid;begin
 if not exists(select 1 from overback_private.order_media_retention r join storage.objects s on s.id=r.object_id and s.name=r.object_path and s.bucket_id='catalog-media' where r.order_id=o) then raise exception 'retention identity absent';end if;
 begin update public.customer_order_lines set historical_image_path=null where order_id=o;raise exception 'snapshot mutation accepted';exception when invalid_parameter_value then if sqlerrm<>'order_image_immutable' then raise;end if;end;
end$$;
set local role authenticated;
do $$declare a uuid;q jsonb;h uuid;o uuid;ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 if not exists(select 1 from public.customer_order_lines where order_id=current_setting('qa.image_order')::uuid and historical_image_path='products/34050000-0000-4000-8000-000000000030.webp') then raise exception 'snapshot changed with catalog';end if;
 select id into strict a from public.customer_addresses where active;
 q:=public.overback_checkout_quote(a,'SAR',ls);
 h:=(public.overback_reserve_checkout(gen_random_uuid(),a,'SAR',ls,q)->>'hold_id')::uuid;
 o:=public.overback_place_cod_order(h);
 if not exists(select 1 from public.customer_order_lines where order_id=o and historical_image_path is null) then raise exception 'external image treated as managed';end if;
end$$;
reset role;
select set_config('request.jwt.claims','{"sub":"13b00000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"13b00000-0000-4000-8000-000000000021"}',true);
set local role authenticated;
do $$begin
 if exists(select 1 from public.customer_order_lines where order_id=current_setting('qa.image_order')::uuid) then raise exception 'foreign order line exposed';end if;
 begin perform 1 from overback_private.order_media_retention;raise exception 'private retention exposed';exception when insufficient_privilege then null;end;
end$$;
reset role;
rollback to savepoint qa_order_media;
release savepoint qa_order_media;
set constraints all deferred;
\echo 'Order image snapshot metadata regression checked'
