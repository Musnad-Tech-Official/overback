savepoint qa_deletion;
reset role;
insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
 ('330c0000-0000-4000-8000-000000000001','deletion-owner@example.invalid',now(),false),
 ('330c0000-0000-4000-8000-000000000002','deletion-customer@example.invalid',now(),false),
 ('330c0000-0000-4000-8000-000000000003','deletion-other@example.invalid',now(),false);
insert into auth.sessions(id,user_id) values
 ('330c0000-0000-4000-8000-000000000011','330c0000-0000-4000-8000-000000000001'),
 ('330c0000-0000-4000-8000-000000000012','330c0000-0000-4000-8000-000000000002'),
 ('330c0000-0000-4000-8000-000000000013','330c0000-0000-4000-8000-000000000003');
insert into public.staff_memberships(user_id,role,active) values('330c0000-0000-4000-8000-000000000001','owner',true);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"330c0000-0000-4000-8000-000000000002","role":"authenticated","session_id":"330c0000-0000-4000-8000-000000000012","is_anonymous":false}',true);
do $test$ declare actor uuid:='330c0000-0000-4000-8000-000000000002';r jsonb;begin
 if public.overback_account_deletion('state',actor)->>'state'<>'none' then raise exception 'initial state';end if;
 r:=public.overback_account_deletion('request',actor);
 if r->>'state'<>'requested' or public.overback_account_deletion('request',actor)->>'id' is distinct from r->>'id' then raise exception 'duplicate request';end if;
 begin perform public.overback_account_deletion('list',actor);raise exception 'customer queue access';exception when insufficient_privilege then null;end;
 begin perform public.overback_account_deletion('state','330c0000-0000-4000-8000-000000000003');raise exception 'cross actor';exception when insufficient_privilege then null;end;
 begin perform count(*) from overback_private.account_deletion_requests;raise exception 'direct access';exception when insufficient_privilege then null;end;
end $test$;
select set_config('request.jwt.claims','{"sub":"330c0000-0000-4000-8000-000000000003","role":"authenticated","session_id":"330c0000-0000-4000-8000-000000000013","is_anonymous":false}',true);
do $test$ begin
 if public.overback_account_deletion('state','330c0000-0000-4000-8000-000000000003')->>'state'<>'none' then raise exception 'own state leak';end if;
end $test$;
select set_config('request.jwt.claims','{"sub":"330c0000-0000-4000-8000-000000000001","role":"authenticated","session_id":"330c0000-0000-4000-8000-000000000011","is_anonymous":false}',true);
do $test$ declare actor uuid:='330c0000-0000-4000-8000-000000000001';q jsonb;begin
 if public.overback_account_deletion('request',actor)->>'state'<>'staff' then raise exception 'staff self deletion';end if;
 q:=public.overback_account_deletion('list',actor);
 if jsonb_array_length(q)<>1 or q->0->>'user_id'<>'330c0000-0000-4000-8000-000000000002' then raise exception 'owner queue';end if;
 if public.overback_account_deletion('review',actor,(q->0->>'id')::uuid)->>'state'<>'reviewing' then raise exception 'owner review';end if;
end $test$;
select set_config('request.jwt.claims','{"sub":"330c0000-0000-4000-8000-000000000002","role":"authenticated","session_id":"330c0000-0000-4000-8000-000000000012","is_anonymous":false}',true);
do $test$ declare actor uuid:='330c0000-0000-4000-8000-000000000002';r jsonb;begin
 r:=public.overback_account_deletion('state',actor);
 if r->>'state'<>'reviewing' then raise exception 'review state';end if;
 if public.overback_account_deletion('cancel',actor,(r->>'id')::uuid)->>'state'<>'cancelled' then raise exception 'cancel';end if;
 if public.overback_account_deletion('request',actor)->>'id' is not distinct from r->>'id' then raise exception 'reopen reused ID';end if;
 for i in 2..5 loop
  r:=public.overback_account_deletion('state',actor);
  perform public.overback_account_deletion('cancel',actor,(r->>'id')::uuid);
  if i<5 then perform public.overback_account_deletion('request',actor);end if;
 end loop;
 begin perform public.overback_account_deletion('request',actor);raise exception 'request limit bypass';exception when invalid_parameter_value then null;end;
end $test$;
reset role;
do $test$ begin
 if (select count(*) from auth.users where id in ('330c0000-0000-4000-8000-000000000001','330c0000-0000-4000-8000-000000000002','330c0000-0000-4000-8000-000000000003'))<>3 then raise exception 'unexpected account deletion';end if;
end $test$;
rollback to savepoint qa_deletion;
release savepoint qa_deletion;
