reset role;
set constraints all immediate;
savepoint qa_store_information;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $test$ declare a uuid:=auth.uid();v uuid;d uuid;begin
 if public.overback_manage_store_information(a,'list')<>'[]'::jsonb then raise exception 'unexpected seed content';end if;
 v:=(public.overback_manage_store_information(a,'save','privacy',null,null,'QA title','QA first draft')->0->>'draft_revision')::uuid;
 if v is null or exists(select 1 from public.store_information_pages) then raise exception 'draft leaked';end if;
 perform set_config('qa.store_page_first',v::text,true);
 perform public.overback_manage_store_information(a,'publish','privacy',v,null);
 if not exists(select 1 from public.store_information_pages where slug='privacy' and revision_id=v and body='QA first draft') then raise exception 'publication missing';end if;
 d:=(public.overback_manage_store_information(a,'save','privacy',v,v,'QA title','QA second draft')->0->>'draft_revision')::uuid;
 if d is null or d=v then raise exception 'version missing';end if;
 if not exists(select 1 from public.store_information_pages where slug='privacy' and revision_id=v and body='QA first draft') then raise exception 'draft overwritten public content';end if;
 begin perform public.overback_manage_store_information(a,'publish','privacy',v,v);raise exception 'stale draft published';exception when invalid_parameter_value then null;end;
 perform set_config('qa.store_page_second',d::text,true);
end $test$;
reset role;
set local role anon;
do $test$ begin
 if not exists(select 1 from public.store_information_pages where slug='privacy' and body='QA first draft') then raise exception 'guest read failed';end if;
 begin perform public.overback_manage_store_information(null,'list');raise exception 'anonymous admin';exception when insufficient_privilege then null;end;
 begin perform count(*) from overback_private.store_page_revisions;raise exception 'draft privacy';exception when insufficient_privilege then null;end;
end $test$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $test$ begin
 begin perform public.overback_manage_store_information(auth.uid(),'list');raise exception 'customer staff access';exception when insufficient_privilege then null;end;
 begin update public.store_information_pages set body='tampered';raise exception 'direct public write';exception when insufficient_privilege then null;end;
end $test$;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $test$ declare a uuid:=auth.uid();v uuid:=current_setting('qa.store_page_first')::uuid;d uuid:=current_setting('qa.store_page_second')::uuid;begin
 perform public.overback_manage_store_information(a,'publish','privacy',d,v);
 if not exists(select 1 from public.store_information_pages where slug='privacy' and body='QA second draft') then raise exception 'second publication missing';end if;
 perform public.overback_manage_store_information(a,'unpublish','privacy',d,d);
 if exists(select 1 from public.store_information_pages) then raise exception 'withdrawn publication visible';end if;
 if public.overback_manage_store_information(a,'list')->0->>'draft_revision' is distinct from d::text then raise exception 'draft lost';end if;
end $test$;
reset role;
do $test$ begin
 if (select count(*) from overback_private.store_page_revisions)<>2 or (select count(*) from overback_private.store_page_publication_events)<>3 then raise exception 'publication history mismatch';end if;
end $test$;
rollback to savepoint qa_store_information;
release savepoint qa_store_information;
\echo 'Versioned store information draft/publish/withdraw and role isolation verified'
