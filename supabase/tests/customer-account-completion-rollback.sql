-- Isolated metadata and authorization regression, not a physical Storage integration test.
reset role;
set constraints all immediate;
savepoint qa_account_completion;
set constraints all deferred;
insert into auth.users(id,email,email_confirmed_at,is_anonymous,encrypted_password) values
 ('330d0000-0000-4000-8000-000000000001','account-owner@example.invalid',now(),false,null),
 ('330d0000-0000-4000-8000-000000000002','account-customer@example.invalid',now(),false,null),
 ('330d0000-0000-4000-8000-000000000003','account-other@example.invalid',now(),false,'fixture-only-not-a-password-hash');
insert into auth.sessions(id,user_id) values
 ('330d0000-0000-4000-8000-000000000011','330d0000-0000-4000-8000-000000000001'),
 ('330d0000-0000-4000-8000-000000000012','330d0000-0000-4000-8000-000000000002'),
 ('330d0000-0000-4000-8000-000000000013','330d0000-0000-4000-8000-000000000003');
insert into public.staff_memberships(user_id,role,active) values('330d0000-0000-4000-8000-000000000001','owner',true);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"330d0000-0000-4000-8000-000000000002","role":"authenticated","session_id":"330d0000-0000-4000-8000-000000000012","is_anonymous":false}',true);
do $test$ declare p text:=auth.uid()::text||'/avatar';r jsonb;begin
 if public.overback_own_password_capability(auth.uid()) is distinct from false then raise exception 'passwordless fixture mismatch';end if;
 begin perform public.overback_own_password_capability('330d0000-0000-4000-8000-000000000003');raise exception 'cross account password capability';exception when insufficient_privilege then null;end;
 insert into storage.objects(bucket_id,name) values('customer-avatars',p);
 r:=public.overback_account_deletion('request',auth.uid());
 perform set_config('qa.account_completion_request',r->>'id',true);
 if overback_private.customer_avatar_writable() then raise exception 'avatar writes still enabled during open deletion request';end if;
 if not exists(select 1 from storage.objects where bucket_id='customer-avatars' and name=p) then raise exception 'request automatically erased avatar';end if;
 begin perform public.overback_account_erasure_avatar_present(auth.uid(),(r->>'id')::uuid);raise exception 'customer accessed owner review';exception when insufficient_privilege then null;end;
end $test$;
select set_config('request.jwt.claims','{"sub":"330d0000-0000-4000-8000-000000000001","role":"authenticated","session_id":"330d0000-0000-4000-8000-000000000011","is_anonymous":false}',true);
do $test$ declare r uuid:=current_setting('qa.account_completion_request')::uuid;begin
 perform public.overback_account_deletion('review',auth.uid(),r);
 if public.overback_account_erasure_avatar_present(auth.uid(),r) is distinct from true then raise exception 'avatar inventory missing';end if;
end $test$;
select set_config('request.jwt.claims','{"sub":"330d0000-0000-4000-8000-000000000002","role":"authenticated","session_id":"330d0000-0000-4000-8000-000000000012","is_anonymous":false}',true);
do $test$ declare n int;begin
 delete from storage.objects where bucket_id='customer-avatars' and name=auth.uid()::text||'/avatar';get diagnostics n=row_count;
 if n<>1 then raise exception 'own avatar removal blocked';end if;
 begin insert into storage.objects(bucket_id,name) values('customer-avatars',auth.uid()::text||'/avatar');raise exception 'reupload allowed';exception when insufficient_privilege then null;end;
 perform public.overback_account_deletion('cancel',auth.uid(),current_setting('qa.account_completion_request')::uuid);
 if not overback_private.customer_avatar_writable() then raise exception 'cancel did not restore avatar writes';end if;
end $test$;
select set_config('request.jwt.claims','{"sub":"330d0000-0000-4000-8000-000000000003","role":"authenticated","session_id":"330d0000-0000-4000-8000-000000000013","is_anonymous":false}',true);
do $test$ begin if public.overback_own_password_capability(auth.uid()) is distinct from true then raise exception 'password fixture mismatch';end if;end $test$;
reset role;
set constraints all immediate;
rollback to savepoint qa_account_completion;
release savepoint qa_account_completion;
set constraints all deferred;
