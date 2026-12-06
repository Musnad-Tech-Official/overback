-- Stage 10A fixture prepared a paid order with two allocated units and an active courier.
reset role;
create temporary table qa_before_dispatch as select * from public.inventory_balances;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid;begin
 select order_id into strict o from qa_transfers;
 begin perform public.overback_dispatch_queue('ready_for_dispatch',0);raise exception 'sales read warehouse queue';exception when insufficient_privilege then null;end;
 begin perform public.overback_dispatch_order(o);raise exception 'sales issued stock';exception when insufficient_privilege then null;end;
end$$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid;begin
 select order_id into strict o from qa_transfers;
 if not exists(select 1 from jsonb_array_elements(public.overback_dispatch_queue('ready_for_dispatch',0)) q where q->>'order_id'=o::text and (q->>'courier_available')::boolean and not(q ? 'address_snapshot') and not(q ? 'customer_id') and not(q ? 'quote')) then raise exception 'warehouse queue missing or leaked data';end if;
 if public.overback_dispatch_order(o)<>'out_for_delivery' then raise exception 'dispatch failed';end if;
 if public.overback_dispatch_order(o)<>'out_for_delivery' then raise exception 'dispatch retry failed';end if;
end$$;
reset role;
do $$declare o uuid;v uuid:='34050000-0000-4000-8000-000000000030';expected numeric;begin
 select order_id into strict o from qa_transfers;
 select round(stock_value_yer*2/quantity,6) into strict expected from qa_before_dispatch where variant_id=v;
 if (select quantity from public.inventory_balances where variant_id=v)<>11 then raise exception 'wrong physical issue';end if;
 if (select sum(cost_yer) from overback_private.order_stock_issue_lines where order_id=o) is distinct from expected then raise exception 'wrong moving-average issue cost';end if;
 if (select stock_value_yer from public.inventory_balances where variant_id=v) is distinct from (select stock_value_yer-expected from qa_before_dispatch where variant_id=v) then raise exception 'wrong remaining value';end if;
 if (select sum(overback_private.held_quantity(id)) from public.inventory_lots)<>0 then raise exception 'issued hold still reserved';end if;
 if (select sum(quantity_delta) from public.inventory_movements where kind='order_issue')<>-2 then raise exception 'duplicate or missing movement';end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid;begin
 select order_id into strict o from qa_transfers;
 if public.overback_return_dispatched_order(o,'QA inspected full return')<>'returned_to_warehouse' then raise exception 'return failed';end if;
 if public.overback_return_dispatched_order(o,'QA inspected full return')<>'returned_to_warehouse' then raise exception 'return retry failed';end if;
 begin perform public.overback_dispatch_order(o);raise exception 'returned order dispatched twice';exception when invalid_parameter_value then null;end;
end$$;
reset role;
do $$declare o uuid;begin
 select order_id into strict o from qa_transfers;
 if exists(select 1 from qa_before_dispatch b join public.inventory_balances i using(variant_id) where b.quantity<>i.quantity or b.stock_value_yer<>i.stock_value_yer) then raise exception 'return did not restore quantity and value';end if;
 if (select sum(quantity_delta) from public.inventory_movements where kind in ('order_issue','order_return'))<>0 or (select sum(value_delta_yer) from public.inventory_movements where kind in ('order_issue','order_return'))<>0 then raise exception 'reversal mismatch';end if;
 if not exists(select 1 from public.order_transfers where order_id=o and status='verified') then raise exception 'physical return changed payment';end if;
end$$;
