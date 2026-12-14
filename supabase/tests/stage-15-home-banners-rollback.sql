-- Existing local catalog/admin fixtures; no live business records.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
insert into public.home_banners(title,image_url,active,target_kind,product_id,cta) values
 ('QA published','https://example.invalid/a.webp',true,'product','34050000-0000-4000-8000-000000000020','Open'),
 ('QA hidden product','https://example.invalid/b.webp',true,'product','34050000-0000-4000-8000-000000000021','Open');
insert into public.home_banners(title,image_url,active,starts_at) values ('QA future','https://example.invalid/a.webp',true,now()+interval '1 day');
insert into public.home_banners(title,image_url,active) values ('QA draft','https://example.invalid/a.webp',false);
insert into public.home_banners(title,image_url,active,ends_at) values ('QA expired','https://example.invalid/a.webp',true,now()-interval '1 day');
do $$begin
 if (select count(*) from public.home_banners)<>5 then raise exception 'admin banner read failed';end if;
 begin insert into public.home_banners(title,image_url,target_kind,cta) values ('bad','https://example.invalid/a.webp','product','Open');raise exception 'invalid target accepted';exception when check_violation then null;end;
 begin insert into public.home_banners(title,image_url) values ('bad','http://example.invalid/a');raise exception 'insecure image accepted';exception when check_violation then null;end;
end$$;
reset role;
set local role anon;
do $begin
 begin perform public.overback_delete_inactive_banner('34050000-0000-4000-8000-000000000020','QA draft');raise exception 'anon deletion accepted';exception when insufficient_privilege then null;end;
 if (select array_agg(title order by title) from public.home_banners) is distinct from array['QA published']::text[] then raise exception 'banner public visibility failed';end if;
 begin update public.home_banners set active=true;raise exception 'anon write accepted';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$begin
 begin perform public.overback_delete_inactive_banner('34050000-0000-4000-8000-000000000020','QA draft');raise exception 'customer deletion accepted';exception when insufficient_privilege then null;end;
 if (select count(*) from public.home_banners)<>1 then raise exception 'customer visibility failed';end if;
 begin insert into public.home_banners(title,image_url) values ('bad','https://example.invalid/a.webp');raise exception 'customer banner write allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;

-- Verify the new guarded operation after all migrations are installed.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $qa$declare draft_id uuid; published_id uuid;begin
 select id into draft_id from public.home_banners where title='QA draft';
 select id into published_id from public.home_banners where title='QA published';
 begin perform public.overback_delete_inactive_banner(published_id,'QA published');raise exception 'active banner deletion accepted';exception when serialization_failure then null;end;
 begin perform public.overback_delete_inactive_banner(draft_id,'incorrect title');raise exception 'stale deletion accepted';exception when serialization_failure then null;end;
 if public.overback_delete_inactive_banner(draft_id,'QA draft') is distinct from 'deleted' or exists(select 1 from public.home_banners where id=draft_id) then raise exception 'inactive banner deletion failed';end if;
end$qa$;
reset role;
