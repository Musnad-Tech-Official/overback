reset role;
set constraints all immediate;
savepoint qa_public_preferences;
update public.staff_memberships set role='owner',active=true where user_id='11b40000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $test$ declare rev uuid;next uuid;ord text[]:=array['privacy','about','terms','returns','delivery'];begin
 select revision into strict rev from public.store_public_preferences;
 next:=public.overback_save_store_public_preferences(auth.uid(),rev,ord,'qa@example.invalid','+967777000000');
 if next=rev or not exists(select 1 from public.store_public_preferences where revision=next and page_order=ord) then raise exception 'preferences not saved';end if;
 begin perform public.overback_save_store_public_preferences(auth.uid(),rev,ord,null,null);raise exception 'stale revision accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_save_store_public_preferences(auth.uid(),next,array['about','about','terms','returns','delivery'],null,null);raise exception 'duplicate ordering accepted';exception when check_violation then null;end;
end $test$;
reset role;
set local role anon;
do $test$ begin
 if not exists(select 1 from public.store_public_preferences where contact_email='qa@example.invalid') then raise exception 'public contact not readable';end if;
 begin update public.store_public_preferences set contact_email=null;raise exception 'anonymous write';exception when insufficient_privilege then null;end;
end $test$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $test$ declare rev uuid;begin
 select revision into strict rev from public.store_public_preferences;
 begin perform public.overback_save_store_public_preferences(auth.uid(),rev,array['about','terms','privacy','returns','delivery'],null,null);raise exception 'customer wrote public settings';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_public_preferences;
release savepoint qa_public_preferences;
set constraints all deferred;
