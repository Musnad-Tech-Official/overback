savepoint qa_inventory_alerts;
reset role;
-- Reuse the isolated stage 06 receipt fixture (13 units; both lots expired by preceding test).
update public.staff_memberships set active=true,role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
update public.inventory_lots set expires_on=(now() at time zone 'Asia/Aden')::date+5 where lot_code='B';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $test$ declare v uuid:='34050000-0000-4000-8000-000000000030';begin
 if public.overback_inventory_monitor('set',p_variant=>v,p_threshold=>15)->>'state'<>'saved' then raise exception 'threshold save';end if;
 if not exists(select 1 from jsonb_array_elements(public.overback_inventory_monitor('low')) x where x->>'variant_id'=v::text and x->>'physical_quantity'='13' and x->>'reorder_quantity'='15') then raise exception 'low stock missing';end if;
 if public.overback_inventory_monitor('set',p_variant=>v,p_threshold=>15)->>'state'<>'saved' then raise exception 'threshold retry';end if;
 begin perform public.overback_inventory_monitor('set',p_variant=>v,p_threshold=>10,p_expected=>12);raise exception 'stale threshold accepted';exception when serialization_failure then null;end;
 perform public.overback_inventory_monitor('set',p_variant=>v,p_threshold=>10,p_expected=>15);
 if exists(select 1 from jsonb_array_elements(public.overback_inventory_monitor('low')) x where x->>'variant_id'=v::text) then raise exception 'false low stock';end if;
 perform public.overback_inventory_monitor('set',p_variant=>v,p_expected=>10);
 if not exists(select 1 from jsonb_array_elements(public.overback_inventory_monitor('settings')) x where x->>'variant_id'=v::text and x->'reorder_quantity'='null'::jsonb) then raise exception 'threshold clear';end if;
 if not exists(select 1 from jsonb_array_elements(public.overback_inventory_monitor('expiry',p_days=>7)) x where x->>'lot_code'='B') then raise exception 'near expiry missing';end if;
 if not exists(select 1 from jsonb_array_elements(public.overback_inventory_monitor('expired')) x where x->>'lot_code'='A') then raise exception 'expired lot missing';end if;
 begin perform public.overback_inventory_monitor('expiry',p_days=>1000);raise exception 'unbounded days';exception when invalid_parameter_value then null;end;
 begin perform count(*) from overback_private.inventory_reorder_settings;raise exception 'private threshold read';exception when insufficient_privilege then null;end;
 if (select quantity from public.inventory_balances where variant_id=v)<>13 or (select count(*) from public.inventory_movements)<>3 then raise exception 'monitor changed stock';end if;
end $test$;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000099","role":"authenticated","is_anonymous":false}',true);
do $test$ begin
 begin perform public.overback_inventory_monitor('low');raise exception 'customer monitor access';exception when insufficient_privilege then null;end;
 begin perform public.overback_inventory_monitor('set',p_variant=>'34050000-0000-4000-8000-000000000030',p_threshold=>1);raise exception 'customer threshold access';exception when insufficient_privilege then null;end;
end $test$;
reset role;
set local role anon;
do $test$ begin
 begin perform public.overback_inventory_monitor('low');raise exception 'anon monitor access';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_inventory_alerts;
release savepoint qa_inventory_alerts;
