reset role;
savepoint qa_address_preferences;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare actor uuid:=auth.uid();reg uuid:='34050000-0000-4000-8000-000000000001';area uuid:='38000000-0000-4000-8000-000000000001';old uuid;replacement uuid;begin
 select id into strict old from public.customer_addresses where active;
 if public.overback_customer_default_address(actor,reg) is not null then raise exception 'unexpected default';end if;
 if public.overback_set_customer_default_address(actor,reg,old)<>old then raise exception 'default write failed';end if;
 if public.overback_customer_default_address(actor,reg)<>old then raise exception 'default missing';end if;
 replacement:=public.overback_replace_customer_address(old,area,'QA revised','777000002','QA revised address');
 if replacement=old or public.overback_customer_default_address(actor,reg)<>replacement then raise exception 'replacement default mismatch';end if;
 if exists(select 1 from public.customer_addresses where id=old and active) or not exists(select 1 from public.customer_addresses where id=replacement and active and recipient='QA revised') then raise exception 'address replacement failed';end if;
 begin perform public.overback_set_customer_default_address(actor,reg,old);raise exception 'archived default accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_customer_default_address('38000000-0000-4000-8000-000000000020',reg);raise exception 'foreign default read accepted';exception when insufficient_privilege then null;end;
 perform set_config('qa.default_address',replacement::text,true);
 update public.customer_addresses set active=false where id=replacement;
 if public.overback_customer_default_address(actor,reg) is not null then raise exception 'archived default returned';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $$begin
 begin perform public.overback_set_customer_default_address(auth.uid(),'34050000-0000-4000-8000-000000000001',current_setting('qa.default_address')::uuid);raise exception 'foreign default accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_replace_customer_address(current_setting('qa.default_address')::uuid,'38000000-0000-4000-8000-000000000001','QA foreign','777000003','QA foreign address');raise exception 'foreign replacement accepted';exception when invalid_parameter_value then null;end;
end $$;
reset role;
rollback to savepoint qa_address_preferences;
release savepoint qa_address_preferences;
