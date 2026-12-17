\ir cod-dispatched-fixture.sql
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"12e30000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"12e30000-0000-4000-8000-000000000021"}',true);
do $$begin perform public.overback_record_delivery((select id from qa_partial_online),'delivered','304','QA partial sale delivered');end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$begin perform public.overback_settle_accounted_collection((select id from qa_partial_online),current_setting('qa.manual_lifecycle_drawer')::uuid,'304','QA actual cash received');end$$;
set constraints all immediate;
reset role;
