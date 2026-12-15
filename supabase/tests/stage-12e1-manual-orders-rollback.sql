-- Local rollback test: uses the clean-cutover and POS fixture, not hosted data.
reset role;
set constraints all deferred;
select set_config('qa.manual_area',(select id::text from public.delivery_areas where active limit 1),true);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare k uuid:='12e00000-0000-4000-8000-000000000001';a uuid:=current_setting('qa.manual_area')::uuid;q jsonb;lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":2}]';begin
 q:=public.overback_manual_order_quote(k,a,'YER',lines);
 if q->>'address_id' is distinct from k::text or (q->>'total_yer')::numeric<>(q->>'products_yer')::numeric+(q->>'delivery_yer')::numeric then raise exception 'manual quote mismatch';end if;
 if public.overback_place_manual_order(k,'whatsapp',a,'QA recipient','777000000','QA delivery address','YER',lines,q) is distinct from k or public.overback_place_manual_order(k,'whatsapp',a,'QA recipient','777000000','QA delivery address','YER',lines,q) is distinct from k then raise exception 'manual exact retry failed';end if;
 begin perform public.overback_place_manual_order(k,'phone',a,'QA recipient','777000000','QA delivery address','YER',lines,q);raise exception 'manual conflicting replay accepted';exception when invalid_parameter_value then if sqlerrm<>'manual_order_request_conflict' then raise;end if;end;
 if not exists(select 1 from public.customer_orders where id=k and source='whatsapp' and customer_id is null and status='pending_confirmation') then raise exception 'manual staff read missing';end if;
end$$;
reset role;
do $$declare o public.customer_orders%rowtype;begin
 select * into strict o from public.customer_orders where id='12e00000-0000-4000-8000-000000000001';
 if not exists(select 1 from overback_private.checkout_holds h where h.id=o.hold_id and h.user_id is null and h.converted_at is not null and h.released_at is null) or (select sum(quantity) from overback_private.checkout_allocations where hold_id=o.hold_id)<>2 then raise exception 'manual allocation mismatch';end if;
 if (select count(*) from overback_private.ledger_journals)<>2 or (select quantity from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030')<>11 then raise exception 'manual order prematurely posted stock or ledger';end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$begin
 if exists(select 1 from public.customer_orders where id='12e00000-0000-4000-8000-000000000001') then raise exception 'manual customer data exposed';end if;
 begin perform public.overback_manual_order_quote(gen_random_uuid(),current_setting('qa.manual_area')::uuid,'YER','[]');raise exception 'customer manual quote allowed';exception when insufficient_privilege then null;end;
 begin perform public.overback_place_manual_order(gen_random_uuid(),'phone',current_setting('qa.manual_area')::uuid,'QA recipient','777000000','QA delivery address','YER','[]','{}');raise exception 'customer manual order allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$begin
 if public.overback_change_order('12e00000-0000-4000-8000-000000000001','cancel')<>'cancelled' then raise exception 'manual cancellation failed';end if;
end$$;
reset role;
do $$begin
 if not exists(select 1 from overback_private.checkout_holds where request_id='12e00000-0000-4000-8000-000000000001' and user_id is null and released_at is not null) then raise exception 'manual cancellation did not release stock';end if;
 if has_function_privilege('anon','public.overback_place_manual_order(uuid,text,uuid,text,text,text,text,jsonb,jsonb)','EXECUTE') then raise exception 'anonymous manual order exposed';end if;
end$$;
set constraints all immediate;
