begin;
-- Rollback-only isolated fixtures. Never run without BEGIN/ROLLBACK.
insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
 ('ae9a3100-0000-4000-8000-000000000001','overback-test-owner@example.invalid',now(),false),
 ('ae9a3100-0000-4000-8000-000000000002','overback-test-customer@example.invalid',now(),false),
 ('ae9a3100-0000-4000-8000-000000000003','overback-test-unconfirmed@example.invalid',null,false);
insert into auth.sessions(id,user_id) values
 ('ae9a3100-0000-4000-8000-000000000011','ae9a3100-0000-4000-8000-000000000001'),
 ('ae9a3100-0000-4000-8000-000000000012','ae9a3100-0000-4000-8000-000000000002');
insert into public.staff_memberships(user_id,role,active) values ('ae9a3100-0000-4000-8000-000000000001','owner',true);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"ae9a3100-0000-4000-8000-000000000002","role":"authenticated","session_id":"ae9a3100-0000-4000-8000-000000000012","is_anonymous":false}',true);
do $test$ begin
  begin perform public.overback_staff_manage('list'); raise exception 'customer unexpectedly allowed'; exception when insufficient_privilege then null; end;
  begin perform public.overback_staff_manage('set','overback-test-customer@example.invalid','admin',true); raise exception 'customer escalated'; exception when insufficient_privilege then null; end;
  begin insert into public.staff_memberships(user_id,role,active) values(auth.uid(),'owner',true); raise exception 'direct write allowed'; exception when insufficient_privilege then null; end;
end $test$;
select set_config('request.jwt.claims','{"sub":"ae9a3100-0000-4000-8000-000000000001","role":"authenticated","session_id":"ae9a3100-0000-4000-8000-000000000011","is_anonymous":false}',true);
do $test$ declare r jsonb; begin
  r:=public.overback_staff_manage('list');
  if not (r->'members' @> '[{"user_id":"ae9a3100-0000-4000-8000-000000000001","role":"owner","active":true}]') then raise exception 'owner missing'; end if;
  begin perform public.overback_staff_manage('set','overback-test-owner@example.invalid','admin',false); raise exception 'owner modified'; exception when insufficient_privilege then null; end;
  begin perform public.overback_staff_manage('set','overback-test-customer@example.invalid','owner',true); raise exception 'owner grant allowed'; exception when invalid_parameter_value then null; end;
  begin perform public.overback_staff_manage('set','overback-test-unconfirmed@example.invalid','admin',true); raise exception 'unconfirmed granted'; exception when invalid_parameter_value then null; end;
  r:=public.overback_staff_manage('set','overback-test-customer@example.invalid','inventory',true);
  if r->>'changed'<>'true' then raise exception 'grant failed'; end if;
  r:=public.overback_staff_manage('set','overback-test-customer@example.invalid','inventory',true);
  if r->>'changed'<>'false' then raise exception 'idempotence failed'; end if;
  perform set_config('request.jwt.claims','{"sub":"ae9a3100-0000-4000-8000-000000000002","role":"authenticated","session_id":"ae9a3100-0000-4000-8000-000000000012","is_anonymous":false}',true);
  begin perform public.overback_staff_manage('list'); raise exception 'non-owner staff read allowed'; exception when insufficient_privilege then null; end;
  begin perform public.overback_staff_manage('set','overback-test-customer@example.invalid','admin',true); raise exception 'staff escalation allowed'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims','{"sub":"ae9a3100-0000-4000-8000-000000000001","role":"authenticated","session_id":"ae9a3100-0000-4000-8000-000000000011","is_anonymous":false}',true);
  begin update overback_private.staff_audit set new_active=false; raise exception 'direct audit update allowed'; exception when insufficient_privilege then null; end;
  begin delete from overback_private.staff_audit; raise exception 'direct audit deletion allowed'; exception when insufficient_privilege then null; end;
  r:=public.overback_staff_manage('set','overback-test-customer@example.invalid','sales',false);
  if r->>'changed'<>'true' then raise exception 'disable failed'; end if;
  r:=public.overback_staff_manage('list');
  if not (r->'members' @> '[{"user_id":"ae9a3100-0000-4000-8000-000000000002","role":"sales","active":false}]') then raise exception 'disabled membership missing'; end if;
  if (select count(*) from jsonb_array_elements(r->'audit') e where e->>'target_id'='ae9a3100-0000-4000-8000-000000000002')<>2 then raise exception 'audit mismatch'; end if;
  begin perform count(*) from overback_private.staff_audit; raise exception 'direct audit read allowed'; exception when insufficient_privilege then null; end;
end $test$;
select set_config('request.jwt.claims','{"sub":"ae9a3100-0000-4000-8000-000000000001","role":"authenticated","session_id":"ae9a3100-0000-4000-8000-000000000099","is_anonymous":false}',true);
do $test$ begin
  begin perform public.overback_staff_manage('list'); raise exception 'revoked session allowed'; exception when insufficient_privilege then null; end;
end $test$;
reset role;
set local role anon;
do $test$ begin
  begin perform public.overback_staff_manage('list'); raise exception 'anon RPC allowed'; exception when insufficient_privilege then null; end;
end $test$;
reset role;

rollback;
select 'staff_management_rollback_pass' as result;
