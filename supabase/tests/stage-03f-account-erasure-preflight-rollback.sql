reset role;
set constraints all immediate;
savepoint qa_erasure_preflight;
set constraints all deferred;
insert into overback_private.account_deletion_requests(id,user_id) values('03f00000-0000-4000-8000-000000000001','38000000-0000-4000-8000-000000000010');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","session_id":"38000000-0000-4000-8000-000000000011","is_anonymous":false}',true);
do $test$ begin
 begin perform public.overback_account_erasure_preflight(auth.uid(),'03f00000-0000-4000-8000-000000000001');raise exception 'customer erasure inventory exposed';exception when insufficient_privilege then null;end;
end $test$;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","session_id":"11b40000-0000-4000-8000-000000000091","is_anonymous":false}',true);
do $test$ declare r jsonb;begin
 begin perform public.overback_account_erasure_preflight(auth.uid(),'03f00000-0000-4000-8000-000000000001');raise exception 'unreviewed request exposed';exception when invalid_parameter_value then null;end;
 perform public.overback_account_deletion('review',auth.uid(),'03f00000-0000-4000-8000-000000000001',0);
 r:=public.overback_account_erasure_preflight(auth.uid(),'03f00000-0000-4000-8000-000000000001');
 if r->>'review_only'<>'true' or r->>'request_id'<>'03f00000-0000-4000-8000-000000000001' or r->>'orders'<>'true' or r->>'sessions'<>'true' or r ? 'email' or r ? 'phone' or r ? 'user_id' then raise exception 'privacy review mismatch';end if;
 begin perform public.overback_account_erasure_preflight('38000000-0000-4000-8000-000000000010','03f00000-0000-4000-8000-000000000001');raise exception 'foreign actor allowed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
do $test$ begin if not exists(select 1 from auth.users where id='38000000-0000-4000-8000-000000000010') or not exists(select 1 from public.customer_orders where customer_id='38000000-0000-4000-8000-000000000010') then raise exception 'preflight altered account';end if;end $test$;
rollback to savepoint qa_erasure_preflight;
release savepoint qa_erasure_preflight;
set constraints all deferred;
