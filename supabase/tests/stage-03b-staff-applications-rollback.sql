savepoint qa_staff_applications;
insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
 ('330b0000-0000-4000-8000-000000000001','staff-owner@example.invalid',now(),false),
 ('330b0000-0000-4000-8000-000000000002','staff-applicant@example.invalid',now(),false),
 ('330b0000-0000-4000-8000-000000000003','staff-other@example.invalid',now(),false),
 ('330b0000-0000-4000-8000-000000000004','staff-unconfirmed@example.invalid',null,false);
insert into auth.sessions(id,user_id) values
 ('330b0000-0000-4000-8000-000000000011','330b0000-0000-4000-8000-000000000001'),
 ('330b0000-0000-4000-8000-000000000012','330b0000-0000-4000-8000-000000000002'),
 ('330b0000-0000-4000-8000-000000000013','330b0000-0000-4000-8000-000000000003'),
 ('330b0000-0000-4000-8000-000000000014','330b0000-0000-4000-8000-000000000004');
insert into public.staff_memberships(user_id,role,active) values('330b0000-0000-4000-8000-000000000001','owner',true);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"330b0000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false,"session_id":"330b0000-0000-4000-8000-000000000012"}',true);
do $test$ begin
 if public.overback_staff_application('state')->>'state'<>'none' then raise exception 'initial state';end if;
 if public.overback_staff_application('submit','QA employee','777123456')->>'state'<>'pending' then raise exception 'application state';end if;
 if public.overback_staff_application('submit','QA duplicate','777123456')->>'state'<>'pending' then raise exception 'duplicate state';end if;
 if exists(select 1 from public.staff_memberships) then raise exception 'application granted membership';end if;
 begin perform public.overback_staff_application('approve',p_target=>'330b0000-0000-4000-8000-000000000002',p_role=>'admin',p_note=>'QA self approval');raise exception 'self approval';exception when insufficient_privilege then null;end;
 begin perform public.overback_staff_application('list');raise exception 'customer list';exception when insufficient_privilege then null;end;
end $test$;
select set_config('request.jwt.claims','{"sub":"330b0000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false,"session_id":"330b0000-0000-4000-8000-000000000014"}',true);
do $test$ begin
 begin perform public.overback_staff_application('submit','QA unconfirmed','777123456');raise exception 'unconfirmed application';exception when insufficient_privilege then null;end;
end $test$;
select set_config('request.jwt.claims','{"sub":"330b0000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false,"session_id":"330b0000-0000-4000-8000-000000000013"}',true);
do $test$ begin
 if public.overback_staff_application('state')->>'state'<>'none' then raise exception 'cross user state';end if;
 perform public.overback_staff_application('submit','QA other','777123456');
end $test$;
select set_config('request.jwt.claims','{"sub":"330b0000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false,"session_id":"330b0000-0000-4000-8000-000000000011"}',true);
do $test$ begin
 if jsonb_array_length(public.overback_staff_application('list'))<>2 then raise exception 'owner queue';end if;
 if public.overback_staff_application('approve',p_target=>'330b0000-0000-4000-8000-000000000002',p_role=>'courier',p_note=>'QA approve')->>'state'<>'approved' then raise exception 'owner approval';end if;
 if public.overback_staff_application('reject',p_target=>'330b0000-0000-4000-8000-000000000003',p_note=>'QA reject')->>'state'<>'rejected' then raise exception 'owner rejection';end if;
end $test$;
select set_config('request.jwt.claims','{"sub":"330b0000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false,"session_id":"330b0000-0000-4000-8000-000000000012"}',true);
do $test$ begin
 if public.overback_staff_application('state')->>'state'<>'active' or not exists(select 1 from public.staff_memberships where role='courier' and active) then raise exception 'approved membership';end if;
end $test$;
reset role;
update public.staff_memberships set active=false where user_id='330b0000-0000-4000-8000-000000000002';
set local role authenticated;
do $test$ begin
 if public.overback_staff_application('submit','QA retry','777123456')->>'state'<>'disabled' then raise exception 'disabled resubmission';end if;
end $test$;
select set_config('request.jwt.claims','{"sub":"330b0000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false,"session_id":"330b0000-0000-4000-8000-000000000013"}',true);
do $test$ begin
 if public.overback_staff_application('submit','QA retry','777123456')->>'state'<>'rejected' then raise exception 'rejected resubmission';end if;
end $test$;
reset role;
rollback to savepoint qa_staff_applications;
release savepoint qa_staff_applications;
