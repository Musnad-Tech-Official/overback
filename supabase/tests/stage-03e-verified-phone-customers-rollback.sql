reset role;
set constraints all immediate;
savepoint qa_phone_customers;
set constraints all deferred;
insert into auth.users(id,phone,phone_confirmed_at) values('03e00000-0000-4000-8000-000000000001','967777000000',now());
insert into auth.sessions(id,user_id) values('03e00000-0000-4000-8000-000000000002','03e00000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"03e00000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false,"session_id":"03e00000-0000-4000-8000-000000000002"}',true);
do $test$ declare r jsonb;begin
 if public.overback_customer_checkout_ready() is distinct from true then raise exception 'verified phone customer denied';end if;
 insert into public.customer_profiles(user_id,display_name) values(auth.uid(),'QA phone customer');
 r:=public.overback_account_deletion('request',auth.uid(),null,0);
 if r->>'state'<>'requested' then raise exception 'phone deletion request denied';end if;
 if public.overback_account_deletion('cancel',auth.uid(),(r->>'id')::uuid,0)->>'state'<>'cancelled' then raise exception 'phone cancellation denied';end if;
 begin perform public.overback_account_deletion('list',auth.uid(),null,0);raise exception 'customer staff listing allowed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
update auth.users set phone_confirmed_at=null where id='03e00000-0000-4000-8000-000000000001';
set local role authenticated;
do $test$ begin
 begin perform public.overback_customer_checkout_ready();raise exception 'unverified phone checkout allowed';exception when insufficient_privilege then null;end;
 begin perform public.overback_account_deletion('state',auth.uid(),null,0);raise exception 'unverified phone deletion allowed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
update auth.users set phone_confirmed_at=now() where id='03e00000-0000-4000-8000-000000000001';
insert into public.staff_memberships(user_id,role,active) values('03e00000-0000-4000-8000-000000000001','owner',true);
set local role authenticated;
do $test$ begin
 begin perform public.overback_account_deletion('list',auth.uid(),null,0);raise exception 'phone-only owner listing allowed';exception when insufficient_privilege then null;end;
 if public.overback_account_deletion('state',auth.uid(),null,0)->>'state'<>'staff' then raise exception 'staff account deletion guard missing';end if;
end $test$;
reset role;
rollback to savepoint qa_phone_customers;
release savepoint qa_phone_customers;
set constraints all deferred;
