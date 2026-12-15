-- Isolated banner removal qualification; use only disposable fixture rows.
reset role;
savepoint qa_guarded_banner;
update public.staff_memberships set role='admin',active=true where user_id='34050000-0000-4000-8000-000000000090';
insert into public.home_banners(id,title,image_url,active) values
 ('f1110000-0000-4000-8000-000000000001','QA remove inactive','https://example.invalid/a.webp',false),
 ('f1110000-0000-4000-8000-000000000002','QA keep published','https://example.invalid/b.webp',true);
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
set local role authenticated;
do $qa$begin
 begin perform public.overback_delete_inactive_banner('f1110000-0000-4000-8000-000000000002','QA keep published');raise exception 'active banner deletion accepted';exception when serialization_failure then null;end;
 begin perform public.overback_delete_inactive_banner('f1110000-0000-4000-8000-000000000001','wrong title');raise exception 'stale banner deletion accepted';exception when serialization_failure then null;end;
 -- Run the volatile mutation in its own statement before checking row visibility.
 if public.overback_delete_inactive_banner('f1110000-0000-4000-8000-000000000001','QA remove inactive') is distinct from 'deleted' then raise exception 'inactive banner deletion returned unexpected result';end if;
end $qa$;
reset role;
-- Verify physical row removal outside the authenticated RLS filter and in a fresh statement.
do $qa$begin
 if exists(select 1 from public.home_banners where id='f1110000-0000-4000-8000-000000000001') then raise exception 'inactive banner row still exists';end if;
 if not exists(select 1 from public.home_banners where id='f1110000-0000-4000-8000-000000000002' and active and title='QA keep published') then raise exception 'protected active banner changed';end if;
end $qa$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
set local role authenticated;
do $qa$begin
 begin perform public.overback_delete_inactive_banner('f1110000-0000-4000-8000-000000000002','QA keep published');raise exception 'customer banner deletion accepted';exception when insufficient_privilege then null;end;
end $qa$;
reset role;
set local role anon;
do $qa$begin
 begin perform public.overback_delete_inactive_banner('f1110000-0000-4000-8000-000000000002','QA keep published');raise exception 'anonymous banner deletion accepted';exception when insufficient_privilege then null;end;
end $qa$;
reset role;
rollback to savepoint qa_guarded_banner;
release savepoint qa_guarded_banner;
