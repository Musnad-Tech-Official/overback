-- Run in the existing disposable contract suite after media and manual transfers.
reset role;
savepoint specialist_roles_qa;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
select public.overback_open_support_ticket('16cf0000-0000-4000-8000-000000000001','QA specialist','QA message',null);
reset role;
update public.staff_memberships set role='support',active=true where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare t uuid:='16cf0000-0000-4000-8000-000000000001';begin
 if public.overback_support_ticket_thread(t,true)->>'subject'<>'QA specialist' then raise exception 'support specialist cannot read ticket';end if;
 perform public.overback_reply_support_ticket(t,'16cf0000-0000-4000-8000-000000000002','QA specialist response',true);
 if public.overback_close_support_ticket(t,true)<>'closed' then raise exception 'support specialist cannot close';end if;
 begin insert into public.home_banners(title,image_url) values('QA denied','https://example.invalid/a.webp');raise exception 'support banner insert';exception when insufficient_privilege then null;end;
 if overback_private.payment_manager() or overback_private.catalog_manager() then raise exception 'support gained extra permission';end if;
end$$;
reset role;
update public.staff_memberships set role='content' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$begin
 insert into public.home_banners(title,image_url,active) values('QA specialist banner','https://example.invalid/a.webp',false);
 update public.home_banners set active=true where title='QA specialist banner';if not found then raise exception 'specialist cannot publish';end if;
 insert into storage.objects(bucket_id,name) values('catalog-media','banners/16cf0000-0000-4000-8000-000000000003.webp');
 begin insert into storage.objects(bucket_id,name) values('catalog-media','products/16cf0000-0000-4000-8000-000000000003.webp');raise exception 'content uploaded product media';exception when insufficient_privilege then null;end;
 begin perform public.overback_support_ticket_page(true,null,0);raise exception 'content accessed support';exception when insufficient_privilege then null;end;
 if overback_private.payment_manager() or overback_private.catalog_manager() then raise exception 'content gained extra permission';end if;
end$$;
reset role;
update public.staff_memberships set active=false where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$begin
 update public.home_banners set active=false where title='QA specialist banner';if found then raise exception 'disabled specialist retained permission';end if;
end$$;
reset role;
rollback to savepoint specialist_roles_qa;
release savepoint specialist_roles_qa;
