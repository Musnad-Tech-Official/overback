-- Isolated local fixture: create two COD orders, deliver one and return the failed one.
reset role;
create temporary table qa_delivery(order_id uuid, sequence_no int);
grant select,insert on qa_delivery to authenticated;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare addr uuid;q jsonb;r jsonb;h uuid;o uuid;k integer;lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 select id into strict addr from public.customer_addresses where active;
 for k in 1..2 loop
  q:=public.overback_checkout_quote(addr,'YER',lines);
  r:=public.overback_reserve_checkout(gen_random_uuid(),addr,'YER',lines,q);
  h:=(r->>'hold_id')::uuid;o:=public.overback_place_cod_order(h);
  insert into qa_delivery values(o,k);
 end loop;
 begin perform public.overback_courier_queue(0);raise exception 'customer accessed courier queue';exception when insufficient_privilege then null;end;
end$$;
reset role;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid;begin
 for o in select order_id from qa_delivery loop
  perform public.overback_change_order(o,'confirm');
  perform public.overback_prepare_order(o,'prepare',null);
  perform public.overback_prepare_order(o,'assign','38000000-0000-4000-8000-000000000020');
  perform public.overback_prepare_order(o,'ready',null);
 end loop;
end$$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid;begin
 for o in select order_id from qa_delivery loop
  perform public.overback_dispatch_order(o);
  begin perform public.overback_return_dispatched_order(o,'QA premature return');raise exception 'return before failure';exception when invalid_parameter_value then null;end;
 end loop;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $$declare delivered_id uuid;failed_id uuid;amount text;begin
 select order_id into strict delivered_id from qa_delivery where sequence_no=1;
 select order_id into strict failed_id from qa_delivery where sequence_no=2;
 select q->>'due_at_delivery' into strict amount from jsonb_array_elements(public.overback_courier_queue(0)) q where q->>'order_id'=delivered_id::text;
 if amount::numeric<=0 then raise exception 'missing COD amount';end if;
 begin perform public.overback_record_delivery(delivered_id,'delivered','0','QA delivered');raise exception 'incorrect COD accepted';exception when invalid_parameter_value then null;end;
 if public.overback_record_delivery(delivered_id,'delivered',amount,'QA delivered')<>'delivered' then raise exception 'delivery failed';end if;
 if public.overback_record_delivery(delivered_id,'delivered',amount,'QA delivered')<>'delivered' then raise exception 'delivery retry failed';end if;
 begin perform public.overback_record_delivery(delivered_id,'delivery_failed','0','QA conflict');raise exception 'outcome overwritten';exception when invalid_parameter_value then null;end;
 if public.overback_record_delivery(failed_id,'delivery_failed','0','QA no answer')<>'delivery_failed' then raise exception 'failure not recorded';end if;
 if exists(select 1 from jsonb_array_elements(public.overback_courier_queue(0)) q where q->>'order_id'=delivered_id::text and q->>'phone' is not null) then raise exception 'completed delivery exposed phone';end if;
 begin perform public.overback_settle_collection(delivered_id,amount,'QA unauthorized');raise exception 'courier settled own funds';exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$begin
 if (select count(*) from overback_private.courier_collections)<>1 then raise exception 'COD posted twice or failed collection posted';end if;
end$$;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid;amount text;begin
 select order_id into strict o from qa_delivery where sequence_no=1;
 select q->>'amount' into strict amount from jsonb_array_elements(public.overback_collection_queue(false,0)) q where q->>'order_id'=o::text;
 begin perform public.overback_settle_collection(o,'0','QA wrong');raise exception 'incorrect settlement accepted';exception when invalid_parameter_value then null;end;
 if public.overback_settle_collection(o,amount,'QA received exact funds')<>'settled' then raise exception 'settlement failed';end if;
 if public.overback_settle_collection(o,amount,'QA received exact funds')<>'settled' then raise exception 'settlement retry failed';end if;
 if jsonb_array_length(public.overback_collection_queue(false,0))<>0 or jsonb_array_length(public.overback_collection_queue(true,0))<>1 then raise exception 'settlement queue mismatch';end if;
end$$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid;begin
 select order_id into strict o from qa_delivery where sequence_no=2;
 if public.overback_return_dispatched_order(o,'QA full return')<>'returned_to_warehouse' then raise exception 'failed order not returned';end if;
 select order_id into strict o from qa_delivery where sequence_no=1;
 begin perform public.overback_return_dispatched_order(o,'QA delivered return');raise exception 'delivered order restocked';exception when invalid_parameter_value then null;end;
end$$;
reset role;
do $$begin
 if (select quantity from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030')<>12 then raise exception 'delivery changed stock twice';end if;
 if (select count(*) from overback_private.courier_settlements)<>1 then raise exception 'duplicate settlement';end if;
end$$;
