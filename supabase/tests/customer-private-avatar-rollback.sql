-- Candidate regression: metadata RLS only; real Storage API upload/download still requires integration testing.
reset role;
set constraints all immediate;
savepoint qa_private_avatar;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $test$ declare own_path text:=auth.uid()::text||'/avatar';foreign_path text:='11b40000-0000-4000-8000-000000000090/avatar';begin
 insert into storage.objects(bucket_id,name) values('customer-avatars',own_path);
 if not exists(select 1 from storage.objects where bucket_id='customer-avatars' and name=own_path) then raise exception 'own avatar missing';end if;
 begin insert into storage.objects(bucket_id,name) values('customer-avatars',foreign_path);raise exception 'foreign avatar inserted';exception when insufficient_privilege then null;end;
 begin insert into storage.objects(bucket_id,name) values('customer-avatars',auth.uid()::text||'/extra');raise exception 'extra avatar object inserted';exception when insufficient_privilege then null;end;
end $test$;
reset role;
insert into storage.objects(bucket_id,name) values('customer-avatars','11b40000-0000-4000-8000-000000000090/avatar');
set local role authenticated;
do $test$ declare affected integer;begin
 update storage.objects set metadata=jsonb_build_object('qa',true) where bucket_id='customer-avatars' and name=auth.uid()::text||'/avatar';get diagnostics affected=row_count;if affected<>1 then raise exception 'own avatar update failed';end if;
 if exists(select 1 from storage.objects where bucket_id='customer-avatars' and name='11b40000-0000-4000-8000-000000000090/avatar') then raise exception 'foreign avatar visible';end if;
 update storage.objects set metadata='{}'::jsonb where bucket_id='customer-avatars' and name='11b40000-0000-4000-8000-000000000090/avatar';get diagnostics affected=row_count;if affected<>0 then raise exception 'foreign avatar updated';end if;
 delete from storage.objects where bucket_id='customer-avatars' and name='11b40000-0000-4000-8000-000000000090/avatar';get diagnostics affected=row_count;if affected<>0 then raise exception 'foreign avatar deleted';end if;
 delete from storage.objects where bucket_id='customer-avatars' and name=auth.uid()::text||'/avatar';get diagnostics affected=row_count;if affected<>1 then raise exception 'own avatar removal failed';end if;
end $test$;
reset role;
rollback to savepoint qa_private_avatar;
release savepoint qa_private_avatar;
set constraints all deferred;
