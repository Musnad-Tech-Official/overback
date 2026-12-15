-- Only local rollback test, after reservation tests restored 13 units.
create temporary table qa_orders(order_id uuid, hold_id uuid);
grant select,insert on qa_orders to authenticated;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $test$ declare a uuid;q jsonb;r jsonb;h uuid;o uuid;lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":2}]';begin
 select id into strict a from public.customer_addresses where active;
 q:=public.overback_checkout_quote(a,'YER',lines);
 r:=public.overback_reserve_checkout('39000000-0000-4000-8000-000000000031',a,'YER',lines,q);
 h:=(r->>'hold_id')::uuid;
 o:=public.overback_place_cod_order(h);
 if o is distinct from public.overback_place_cod_order(h) then raise exception 'duplicate order';end if;
 if public.overback_release_checkout(h) or public.overback_active_checkout() is not null then raise exception 'converted hold release/recovery mismatch';end if;
 if not exists(select 1 from public.customer_orders where id=o and total_yer=25500 and payment_method='cash_on_delivery' and address_snapshot->>'recipient'='QA' and status='pending_confirmation' and quote=q) then raise exception 'order snapshot mismatch';end if;
 if not exists(select 1 from public.customer_order_lines where order_id=o and quantity=2 and unit_yer=12500) then raise exception 'order item mismatch';end if;
 begin perform public.overback_change_order(o,'confirm');raise exception 'customer confirmation allowed';exception when insufficient_privilege then null;end;
 begin update public.customer_orders set total_yer=1 where id=o;raise exception 'customer order update allowed';exception when insufficient_privilege then null;end;
 insert into qa_orders values(o,h);
end $test$;
reset role;
-- Expire former hold; committed allocation must still count until order cancellation.
update overback_private.checkout_holds set created_at=statement_timestamp()-interval '20 minutes',expires_at=statement_timestamp()-interval '1 minute' where id=(select hold_id from qa_orders);
do $test$ begin
 if (select sum(overback_private.held_quantity(id)) from public.inventory_lots)<>2 then raise exception 'committed allocation expired';end if;
 if (select quantity from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030')<>13 then raise exception 'order changed physical stock before fulfillment';end if;
end $test$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $test$ declare o uuid;begin
 select order_id into strict o from qa_orders;
 if exists(select 1 from public.customer_orders) or exists(select 1 from public.customer_order_lines) then raise exception 'cross-customer order leak';end if;
 begin perform public.overback_change_order(o,'cancel');raise exception 'cross-customer cancellation allowed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
update public.staff_memberships set role='sales',active=true where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $test$ declare o uuid;begin
 select order_id into strict o from qa_orders;
 if not exists(select 1 from public.customer_orders where id=o) then raise exception 'sales cannot read order';end if;
 if public.overback_change_order(o,'confirm')<>'confirmed' or public.overback_change_order(o,'confirm')<>'confirmed' then raise exception 'staff confirm failed';end if;
 if public.overback_change_order(o,'cancel')<>'cancelled' then raise exception 'staff cancellation failed';end if;
end $test$;
reset role;
do $test$ begin
 if (select sum(overback_private.held_quantity(id)) from public.inventory_lots)<>0 then raise exception 'cancelled order still allocated';end if;
 if (select count(*) from overback_private.order_events)<>3 then raise exception 'order audit mismatch';end if;
end $test$;
set local role anon;
do $test$ begin
 begin perform count(*) from public.customer_orders;raise exception 'guest order read allowed';exception when insufficient_privilege then null;end;
 begin perform public.overback_place_cod_order(null);raise exception 'guest order creation allowed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
