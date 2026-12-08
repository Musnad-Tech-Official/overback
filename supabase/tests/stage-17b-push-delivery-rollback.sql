reset role;
savepoint qa_push_delivery;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $test$ declare d uuid;begin
 d:=public.overback_register_push_device(auth.uid(),'ExpoPushToken[QA_not_a_real_device]','android');
 if d is distinct from public.overback_register_push_device(auth.uid(),'ExpoPushToken[QA_not_a_real_device]','android') then raise exception 'registration replay mismatch';end if;
 perform set_config('qa.push_device',d::text,true);
 begin perform public.overback_claim_push_batch(10);raise exception 'customer push worker exposed';exception when insufficient_privilege then null;end;
 begin perform count(*) from overback_private.push_devices;raise exception 'push tokens exposed';exception when insufficient_privilege then null;end;
end $test$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $test$ begin
 begin perform public.overback_register_push_device(auth.uid(),'ExpoPushToken[QA_not_a_real_device]','android');raise exception 'foreign token hijack';exception when insufficient_privilege then null;end;
 perform public.overback_unregister_push_device(auth.uid(),current_setting('qa.push_device')::uuid);
end $test$;
reset role;
-- Synthetic queue row; no external delivery, no actual device token.
insert into overback_private.push_deliveries(device_id,event_key,event_at) values(current_setting('qa.push_device')::uuid,'order:999999999999999999',clock_timestamp());
set local role service_role;
do $test$ declare r jsonb;j jsonb;rid uuid:=gen_random_uuid();begin
 r:=public.overback_claim_push_batch(10);select x into strict j from jsonb_array_elements(r)x where x->>'token'='ExpoPushToken[QA_not_a_real_device]';
 if j->>'mode'<>'send' then raise exception 'push mode mismatch';end if;
 if public.overback_finish_push_attempt((j->>'id')::uuid,gen_random_uuid(),'ticket',rid) then raise exception 'foreign lease accepted';end if;
 if not public.overback_finish_push_attempt((j->>'id')::uuid,(j->>'lease')::uuid,'ticket',rid) then raise exception 'push ticket failed';end if;
 if jsonb_array_length(public.overback_claim_push_batch(10))<>0 then raise exception 'push repeated before receipt due';end if;
end $test$;
reset role;
update overback_private.push_deliveries set next_at=clock_timestamp()-interval '1 second' where device_id=current_setting('qa.push_device')::uuid;
set local role service_role;
do $test$ declare j jsonb;begin
 select x into strict j from jsonb_array_elements(public.overback_claim_push_batch(10))x;
 if j->>'mode'<>'receipt' or j->>'token' is not null or j->>'receipt_id' is null then raise exception 'receipt claim unsafe';end if;
 if not public.overback_finish_push_attempt((j->>'id')::uuid,(j->>'lease')::uuid,'delivered',null) then raise exception 'receipt completion failed';end if;
end $test$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $test$ begin
 if not public.overback_unregister_push_device(auth.uid(),current_setting('qa.push_device')::uuid) then raise exception 'push opt out failed';end if;
end $test$;
reset role;
do $test$ begin
 if exists(select 1 from overback_private.push_devices where id=current_setting('qa.push_device')::uuid) then raise exception 'push opt out retained token';end if;
end $test$;
rollback to savepoint qa_push_delivery;
release savepoint qa_push_delivery;
