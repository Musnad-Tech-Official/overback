-- ONLY the disposable CircleCI overback_qa database. Build two independently priced carts.
update public.inventory_lots set expires_on=case when lot_code='B' then (now() at time zone 'Asia/Aden')::date+5 else null end;
insert into auth.users(id,email,email_confirmed_at,is_anonymous) values('38000000-0000-4000-8000-000000000020','race-qa@example.invalid',now(),false);
insert into auth.sessions(id,user_id) values('38000000-0000-4000-8000-000000000021','38000000-0000-4000-8000-000000000020');
insert into public.customer_addresses(user_id,area_id,recipient,phone,details) values('38000000-0000-4000-8000-000000000020','38000000-0000-4000-8000-000000000001','QA race','777000002','QA race address');
create table public.qa_checkout_race(user_id uuid primary key, address_id uuid not null, lines jsonb not null, quote jsonb);
insert into public.qa_checkout_race(user_id,address_id,lines) select user_id,id,'[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":8}]'::jsonb from public.customer_addresses;
grant select on public.qa_checkout_race to authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
update public.qa_checkout_race set quote=public.overback_checkout_quote(address_id,'YER',lines) where user_id=auth.uid();
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
update public.qa_checkout_race set quote=public.overback_checkout_quote(address_id,'YER',lines) where user_id=auth.uid();
do $test$ begin
 if (select count(*) from public.qa_checkout_race where quote is not null)<>2 then raise exception 'race quotes missing';end if;
end $test$;
