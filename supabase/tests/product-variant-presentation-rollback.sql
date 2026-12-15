savepoint variant_presentation;
reset role;
do $test$
declare p constant uuid:='34050000-0000-4000-8000-000000000020'; v constant uuid:='34050000-0000-4000-8000-000000000030'; r constant uuid:='34050000-0000-4000-8000-000000000001'; expected bigint; result jsonb;
begin
 update public.catalog_variants set image_url='https://example.invalid/qa-variant.png',color_hex='#AABBCC' where id=v;
 select least(99,coalesce(sum(greatest(l.quantity-overback_private.held_quantity(l.id),0)),0)) into expected from public.inventory_lots l where l.variant_id=v and (l.expires_on is null or l.expires_on >= (statement_timestamp() at time zone 'Asia/Aden')::date);
 result:=public.overback_product_variant_presentation(p,r,'YER');
 if not result @> jsonb_build_array(jsonb_build_object('id',v,'image_url','https://example.invalid/qa-variant.png','color_hex','#AABBCC','max_quantity',expected)) then raise exception 'variant presentation mismatch';end if;
 if public.overback_product_variant_presentation(p,'34050000-0000-4000-8000-000000000002','YER') <> '[]'::jsonb then raise exception 'disabled region leaked';end if;
 begin update public.catalog_variants set color_hex='red' where id=v;raise exception 'invalid swatch accepted';exception when check_violation then null;end;
end $test$;
set local role anon;
do $test$ begin
 if not public.overback_product_variant_presentation('34050000-0000-4000-8000-000000000020','34050000-0000-4000-8000-000000000001','YER') @> '[{"color_hex":"#AABBCC"}]'::jsonb then raise exception 'public presentation missing';end if;
 begin perform count(*) from overback_private.checkout_allocations;raise exception 'private allocations exposed';exception when insufficient_privilege then null;end;
 begin update public.catalog_variants set color_hex='#FFFFFF';raise exception 'anonymous mutation allowed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint variant_presentation;
release savepoint variant_presentation;
