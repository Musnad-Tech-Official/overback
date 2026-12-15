-- Rollback fixtures only. Reuse the catalog admin and product from prior local checks.
update public.staff_memberships set role='admin',active=true where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $test$ begin
 update public.catalog_products set gallery_urls=array['https://example.invalid/a.png','https://example.invalid/b.png'],specifications=array['Color: black'] where id='34050000-0000-4000-8000-000000000020';
 if not found then raise exception 'content update denied';end if;
 begin update public.catalog_products set gallery_urls=array['http://example.invalid/a'] where id='34050000-0000-4000-8000-000000000020';raise exception 'insecure image accepted';exception when check_violation then null;end;
 begin update public.catalog_products set specifications=array['bad'] where id='34050000-0000-4000-8000-000000000020';raise exception 'invalid spec accepted';exception when check_violation then null;end;
end $test$;
reset role;
set local role anon;
do $test$ begin
 if (select cardinality(gallery_urls) from public.catalog_products where id='34050000-0000-4000-8000-000000000020') is distinct from 2 then raise exception 'public gallery not visible';end if;
 if exists(select 1 from public.catalog_products where id='34050000-0000-4000-8000-000000000021') then raise exception 'hidden product visible';end if;
 begin update public.catalog_products set specifications='{}';raise exception 'anon update allowed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
