-- Reuse stage 09 local paid order, no live records.
reset role;
update public.staff_memberships set role='sales',active=true where user_id='34050000-0000-4000-8000-000000000090';
insert into public.staff_memberships(user_id,role,active) values('38000000-0000-4000-8000-000000000020','courier',true) on conflict(user_id) do update set role='courier',active=true;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid;c uuid:='38000000-0000-4000-8000-000000000020';begin
 select order_id into strict o from qa_transfers;
 if jsonb_array_length(public.overback_list_couriers())<>1 then raise exception 'courier listing';end if;
 begin perform public.overback_prepare_order(o,'ready',null);raise exception 'skipped preparation';exception when invalid_parameter_value then null;end;
 if public.overback_prepare_order(o,'prepare',null)<>'preparing' then raise exception 'prepare failed';end if;
 if public.overback_prepare_order(o,'prepare',null)<>'preparing' then raise exception 'prepare retry failed';end if;
 if public.overback_prepare_order(o,'assign',c)<>'preparing' then raise exception 'assign failed';end if;
 if public.overback_prepare_order(o,'ready',null)<>'ready_for_dispatch' then raise exception 'ready failed';end if;
 begin perform public.overback_prepare_order(o,'dispatch',null);raise exception 'premature dispatch';exception when invalid_parameter_value then null;end;
 if not exists(select 1 from public.delivery_assignments where order_id=o and courier_id=c) then raise exception 'assignment missing';end if;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $$declare o uuid;begin
 select order_id into strict o from qa_transfers;
 if not exists(select 1 from public.delivery_assignments where order_id=o) then raise exception 'courier cannot see assignment';end if;
 if exists(select 1 from public.customer_orders where id=o) or exists(select 1 from public.order_transfers where order_id=o) then raise exception 'courier privacy leak';end if;
 begin perform public.overback_prepare_order(o,'ready',null);raise exception 'courier preparation access';exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$begin
 if (select quantity from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030')<>13 then raise exception 'preparation changed physical stock';end if;
end$$;
