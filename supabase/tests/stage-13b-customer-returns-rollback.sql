-- Real online order fixture, no production data. Verify customer access and prepaid refund.
reset role;
set constraints all deferred;
-- Explicit second verified customer for the cross-customer authorization test.
insert into auth.users(id,email,email_confirmed_at,is_anonymous) values('13b00000-0000-4000-8000-000000000020','returns-other-qa@example.invalid',now(),false);
insert into auth.sessions(id,user_id) values('13b00000-0000-4000-8000-000000000021','13b00000-0000-4000-8000-000000000020');
create temp table qa_13b_online(id uuid);
grant select,insert on qa_13b_online to authenticated;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare a uuid;q jsonb;h uuid;o uuid;ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 select id into strict a from public.customer_addresses where active;
 q:=public.overback_checkout_quote(a,'SAR',ls);
 h:=(public.overback_reserve_checkout(gen_random_uuid(),a,'SAR',ls,q)->>'hold_id')::uuid;
 o:=public.overback_place_cod_order(h);
 insert into qa_13b_online values(o);
 if jsonb_array_length(public.overback_my_return_summaries(array[o,'12e30000-0000-4000-8000-000000000001'::uuid]))<>0 then raise exception 'undelivered or foreign manual return shown';end if;
end$$;
reset role;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid:=(select id from qa_13b_online);c uuid:='12e30000-0000-4000-8000-000000000020';begin
 if public.overback_change_order(o,'confirm')<>'confirmed' or public.overback_prepare_order(o,'prepare',null)<>'preparing' or public.overback_prepare_order(o,'assign',c)<>'preparing' or public.overback_prepare_order(o,'ready',null)<>'ready_for_dispatch' then raise exception 'online return fixture preparation';end if;
end$$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$begin if public.overback_dispatch_order((select id from qa_13b_online))<>'out_for_delivery' then raise exception 'online return fixture dispatch';end if;end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"12e30000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"12e30000-0000-4000-8000-000000000021"}',true);
do $$begin if public.overback_record_delivery((select id from qa_13b_online),'delivered','104','QA online delivered')<>'delivered' then raise exception 'online return fixture delivery';end if;end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"13b00000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"13b00000-0000-4000-8000-000000000021"}',true);
do $$declare o uuid:=(select id from qa_13b_online);begin
 if jsonb_array_length(public.overback_my_return_summaries(array[o]))<>0 then raise exception 'foreign order return summary exposed';end if;
 begin perform public.overback_request_my_return(o,'QA foreign order');raise exception 'foreign request accepted';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare o uuid:=(select id from qa_13b_online);k uuid;s jsonb;begin
 s:=public.overback_my_return_summaries(array[o,'12e40000-0000-4000-8000-000000000001'::uuid]);
 if jsonb_array_length(s)<>1 or s->0->>'eligible'<>'true' or (s->0->>'refund_amount')::numeric<>100 then raise exception 'own return preview mismatch';end if;
 k:=public.overback_request_my_return(o,'QA own return');
 if public.overback_request_my_return(o,'QA own return') is distinct from k then raise exception 'own return retry failed';end if;
 s:=public.overback_my_return_summaries(array[o]);
 if s->0->>'return_id'<>k::text or s->0->>'status'<>'requested' or s->0->>'eligible'<>'false' then raise exception 'own return status mismatch';end if;
 begin perform public.overback_request_my_return(o,'QA changed reason');raise exception 'changed request accepted';exception when invalid_parameter_value then if sqlerrm<>'return_request_conflict' then raise;end if;end;
end$$;
reset role;
-- Verified prepaid transfer returns may be refunded through the original wallet;
-- non-resellable goods must not re-enter stock.
create temp table qa_prepaid_return_stock as select * from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030';
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare k uuid:='13b00000-0000-4000-8000-000000000001';begin
 perform public.overback_request_customer_return(k,'12e40000-0000-4000-8000-000000000001','QA prepaid damaged return');
 perform public.overback_review_customer_return(k,true,'QA approved');
end$$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$begin if public.overback_inspect_customer_return('13b00000-0000-4000-8000-000000000001',false,'QA not resellable')<>'received' then raise exception 'prepaid inspection';end if;end$$;
set constraints all immediate;
reset role;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set constraints all deferred;
set local role authenticated;
do $$declare k uuid:='13b00000-0000-4000-8000-000000000001';a uuid:='12e40000-0000-4000-8000-000000000010';begin
 begin perform public.overback_refund_customer_return(k,current_setting('qa.manual_lifecycle_drawer')::uuid,'QA WRONG DRAWER','QA wrong account');raise exception 'wrong account accepted';exception when invalid_parameter_value then if sqlerrm<>'return_original_account_required' then raise;end if;end;
 if public.overback_refund_customer_return(k,a,'QA WALLET REFUND','QA paid wallet refund')<>'refunded' then raise exception 'prepaid refund';end if;
end$$;
set constraints all immediate;
reset role;
do $$begin
 if exists(select 1 from public.inventory_movements where request_id='13b00000-0000-4000-8000-000000000001') or not exists(select 1 from public.inventory_balances b join qa_prepaid_return_stock q using(variant_id) where b.quantity=q.quantity and b.stock_value_yer=q.stock_value_yer) then raise exception 'non-resellable restock';end if;
 if not exists(select 1 from overback_private.finance_account_balance('12e40000-0000-4000-8000-000000000010') b where original_balance=4 and balance_yer=500) then raise exception 'wallet refund balance';end if;
end$$;
