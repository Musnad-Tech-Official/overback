-- Run in disposable chronological upgrade transaction after the existing catalog fixture.
reset role;
set constraints all immediate;
savepoint qa_comparison;
set constraints all deferred;
do $$begin
 if exists(select 1 from public.catalog_categories where comparison_enabled) then raise exception 'comparison must default off';end if;
end$$;
set local role anon;
do $$begin
 if exists(select 1 from public.catalog_categories where comparison_enabled) then raise exception 'comparison default exposed';end if;
 begin update public.catalog_categories set comparison_enabled=true;raise exception 'anon comparison write allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
update public.staff_memberships set role='admin',active=true where user_id='34050000-0000-4000-8000-000000000090';
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
set local role authenticated;
do $$begin
 update public.catalog_categories set comparison_enabled=true where id='34050000-0000-4000-8000-000000000010';
 if not found then raise exception 'admin enable denied';end if;
 update public.catalog_categories set comparison_enabled=true where id='34050000-0000-4000-8000-000000000011';
 if not found then raise exception 'admin hidden category setup denied';end if;
end$$;
reset role;
set local role anon;
do $$begin
 if (select count(*) from public.catalog_categories where active and comparison_enabled)<>1 then raise exception 'public comparison policy mismatch';end if;
 if exists(select 1 from public.catalog_categories where id='34050000-0000-4000-8000-000000000011') then raise exception 'hidden category exposed';end if;
end$$;
reset role;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
set local role authenticated;
do $$begin
 update public.catalog_categories set comparison_enabled=false where id='34050000-0000-4000-8000-000000000010';
 if found then raise exception 'customer comparison write accepted';end if;
 if not exists(select 1 from public.catalog_categories where id='34050000-0000-4000-8000-000000000010' and comparison_enabled) then raise exception 'customer read failed';end if;
end$$;
reset role;
update public.staff_memberships set active=false where user_id='34050000-0000-4000-8000-000000000090';
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
set local role authenticated;
do $$begin
 update public.catalog_categories set comparison_enabled=false where id='34050000-0000-4000-8000-000000000010';
 if found then raise exception 'disabled staff comparison write accepted';end if;
end$$;
reset role;
update public.staff_memberships set active=true where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$begin
 update public.catalog_categories set comparison_enabled=false where id='34050000-0000-4000-8000-000000000010';
 if not found then raise exception 'admin disable denied';end if;
end$$;
reset role;
set local role anon;
do $$begin
 if exists(select 1 from public.catalog_categories where active and comparison_enabled) then raise exception 'withdrawn comparison remains visible';end if;
end$$;
reset role;
rollback to savepoint qa_comparison;
release savepoint qa_comparison;
set constraints all deferred;
\echo 'Category comparison default, admin management and RLS checked'
