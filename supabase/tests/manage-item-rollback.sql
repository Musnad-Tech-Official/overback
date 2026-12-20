set constraints all deferred;
select set_config('qa.supplier',(select supplier_id::text from overback_private.finance_subaccounts where kind='supplier' limit 1),true);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $$
declare
 x jsonb:='{"category":"34050000-0000-4000-8000-000000000010","name":"OverbackTest","description":"sample","specs":["Weight: 1"],"options":[{"name":"Red","color":"Red","prices":[{"region_id":"34050000-0000-4000-8000-000000000001","price":"900","expected":null,"expected_active":null}],"threshold":"2","quantity":"5","cost":"700"}]}';
 pid uuid; vid uuid; req uuid:=gen_random_uuid(); orig jsonb; opt jsonb;
begin
 begin perform public.overback_manage_item(req,x); raise exception 'missing supplier accepted';exception when invalid_parameter_value then null;end;
 if exists(select from catalog_products where name_ar='OverbackTest') then raise exception 'partial insert';end if;
 x:=x||jsonb_build_object('supplier',current_setting('qa.supplier'));
 pid:=public.overback_manage_item(req,x);
 begin perform public.overback_manage_item(req,x);raise exception 'duplicate allowed';exception when unique_violation then null;end;
 select to_jsonb(p) into orig from catalog_products p where id=pid;
 select id,to_jsonb(v) into vid,opt from catalog_variants v where product_id=pid;
 if (select quantity from inventory_balances where variant_id=vid) is distinct from 5::bigint then raise exception 'stock';end if;
 if exists(select from catalog_offers where product_id=pid) then raise exception 'draft visible';end if;
 x:=x||jsonb_build_object('id',pid,'before',orig,'image','https://example.invalid/test.webp','gallery',jsonb_build_array('https://example.invalid/b.webp'),'publish',true,'options',jsonb_build_array(jsonb_build_object('id',vid,'before',opt,'name','Red','color','Red','image','https://example.invalid/red.webp','active',true,'quantity','0')));
 perform public.overback_manage_item(gen_random_uuid(),x);
 begin perform public.overback_manage_item(gen_random_uuid(),x);raise exception 'stale';exception when serialization_failure then null;end;
 perform set_config('qa.pid',pid::text,true);
end $$;
set local role anon;
do $$declare pid uuid:=current_setting('qa.pid')::uuid;begin
 if not exists(select from catalog_offers where product_id=pid and in_stock and display_price='900' and currency_code='YER') then raise exception 'missing customer offer';end if;
 if not exists(select from jsonb_array_elements(overback_browse_catalog('34050000-0000-4000-8000-000000000001','YER',p_search=>'OverbackTest')->'rows') e where e->>'product_id'=pid::text) then raise exception 'missing customer search';end if;
 if not exists(select from catalog_products where id=pid and image_url='https://example.invalid/test.webp' and specifications[1]='Weight: 1') then raise exception 'details';end if;
 if not exists(select from jsonb_array_elements(public.overback_product_variant_presentation(pid,'34050000-0000-4000-8000-000000000001','YER')) e where e->>'image_url'='https://example.invalid/red.webp' and e->>'max_quantity'='5') then raise exception 'mobile presentation';end if;
 if not exists(select from catalog_variants where product_id=pid and image_url='https://example.invalid/red.webp') then raise exception 'variant image';end if;
 begin perform public.overback_manage_item(gen_random_uuid(),'{}');raise exception 'anon allowed';exception when insufficient_privilege then null;end;
end $$;
select 'PASS';
reset role;set constraints all immediate;
