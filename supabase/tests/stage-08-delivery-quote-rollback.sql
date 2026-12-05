-- Rollback only, after inventory contract. Stock fixture was deliberately expired there.
update public.inventory_lots set expires_on=null;
insert into public.delivery_areas(id,region_id,name_ar,fee_yer,active) values('38000000-0000-4000-8000-000000000001','34050000-0000-4000-8000-000000000001','QA area',500,true);
insert into auth.users(id,email,email_confirmed_at,is_anonymous) values('38000000-0000-4000-8000-000000000010','checkout-qa@example.invalid',now(),false);
insert into auth.sessions(id,user_id) values('38000000-0000-4000-8000-000000000011','38000000-0000-4000-8000-000000000010');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $test$ declare a uuid;q jsonb;begin
 insert into public.customer_addresses(area_id,recipient,phone,details) values('38000000-0000-4000-8000-000000000001','QA','777000000','QA address') returning id into a;
 q:=public.overback_checkout_quote(a,'YER','[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":2}]');
 if q->>'total_yer'<>'25500' or q->>'reserved'<>'false' then raise exception 'quote total mismatch: %',q;end if;
 q:=public.overback_checkout_quote(a,'SAR','[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":2}]');
 if (q->>'total_display')::numeric<>204 then raise exception 'FX quote mismatch';end if;
 begin perform public.overback_checkout_quote(a,'YER','[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":99}]');raise exception 'excess stock accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_checkout_quote(a,'YER','[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1},{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]');raise exception 'duplicate variant accepted';exception when invalid_parameter_value then null;end;
 begin update public.delivery_areas set fee_yer=0 where id='38000000-0000-4000-8000-000000000001';if found then raise exception 'customer fee change allowed';end if;exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000099","role":"authenticated"}',true);
 if exists(select 1 from public.customer_addresses) then raise exception 'other address visible';end if;
 begin perform public.overback_checkout_quote(a,'YER','[]');raise exception 'unverified quote accepted';exception when insufficient_privilege then null;end;
end $test$;
reset role;
set local role anon;
do $test$ begin
 begin perform count(*) from public.customer_addresses;raise exception 'guest address access';exception when insufficient_privilege then null;end;
 begin perform public.overback_checkout_quote(null,'YER','[]');raise exception 'guest quote allowed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
