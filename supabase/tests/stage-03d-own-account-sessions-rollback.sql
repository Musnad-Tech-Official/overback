-- Disposable session visibility, with synthetic user-agent metadata only.
reset role;
set constraints all immediate;
savepoint qa_session_inventory;
set constraints all deferred;
insert into auth.sessions(id,user_id,created_at,updated_at,user_agent,not_after) values
 ('03c10000-0000-4000-8000-000000000001','38000000-0000-4000-8000-000000000010',now(),now(),'Mozilla Android private fixture',null),
 ('03c10000-0000-4000-8000-000000000002','38000000-0000-4000-8000-000000000010',now(),now(),'Windows',now()-interval '1 hour'),
 ('03c10000-0000-4000-8000-000000000003','11b40000-0000-4000-8000-000000000090',now(),now(),'Linux',null);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $test$ declare r jsonb;begin
 r:=public.overback_own_account_sessions(auth.uid(),0);
 if r->0->>'id'<>'38000000-0000-4000-8000-000000000011' or r->0->>'current'<>'true' then raise exception 'current session not first';end if;
 if not exists(select 1 from jsonb_array_elements(r) x where x->>'id'='03c10000-0000-4000-8000-000000000001' and x->>'platform'='android' and x->>'current'='false') then raise exception 'own secondary session missing';end if;
 if exists(select 1 from jsonb_array_elements(r) x where x->>'id' in ('03c10000-0000-4000-8000-000000000002','03c10000-0000-4000-8000-000000000003') or x ? 'user_agent' or x ? 'ip' or x ? 'user_id') then raise exception 'session privacy or expiry failure';end if;
 begin perform public.overback_own_account_sessions('11b40000-0000-4000-8000-000000000090',0);raise exception 'foreign session request allowed';exception when insufficient_privilege then null;end;
 begin perform public.overback_own_account_sessions(auth.uid(),-1);raise exception 'bad page allowed';exception when invalid_parameter_value then null;end;
 begin perform public.overback_own_account_sessions(auth.uid(),null);raise exception 'null page allowed';exception when invalid_parameter_value then null;end;
end $test$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"03c10000-0000-4000-8000-000000000002"}',true);
do $test$ begin begin perform public.overback_own_account_sessions(auth.uid(),0);raise exception 'expired session allowed';exception when insufficient_privilege then null;end;end $test$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":true,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $test$ begin begin perform public.overback_own_account_sessions(auth.uid(),0);raise exception 'anonymous sign-in allowed';exception when insufficient_privilege then null;end;end $test$;
reset role;
set local role anon;
do $test$ begin begin perform public.overback_own_account_sessions('38000000-0000-4000-8000-000000000010',0);raise exception 'anon execution allowed';exception when insufficient_privilege then null;end;end $test$;
reset role;
rollback to savepoint qa_session_inventory;
release savepoint qa_session_inventory;
set constraints all deferred;
