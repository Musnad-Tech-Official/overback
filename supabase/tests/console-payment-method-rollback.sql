savepoint console_payments;
reset role;
insert into storage.objects(bucket_id,name) values ('catalog-media','payment-logos/00880000-0000-4000-8000-000000000001.png');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $$
declare
  f jsonb := '{"active":true,"kind":"wallet","provider":"QA console","beneficiary":"QA test","account_number":"0123000","instructions":"Test","currency_code":"YER","logo_path":"payment-logos/00880000-0000-4000-8000-000000000001.png"}';
  prior jsonb; dest uuid;
begin
  if has_function_privilege('anon','public.overback_console_payment_method(uuid,jsonb,jsonb)','execute') then raise exception 'anonymous access';end if;
  begin perform public.overback_console_payment_method(null,f-'logo_path',null);raise exception 'absent logo';exception when invalid_parameter_value then null;end;
  dest := public.overback_console_payment_method(null,f,null);
  if not exists(select 1 from public.payment_destinations where active and id=dest and account_number='0123000') then raise exception 'activation';end if;
  prior := jsonb_build_object('active',true,'instructions','Test','logo_path',f->>'logo_path');
  perform public.overback_console_payment_method(dest,f||'{"active":false}',prior);
  begin perform public.overback_console_payment_method(dest,f,prior);raise exception 'stale write';exception when serialization_failure then null;end;
  perform public.overback_console_payment_method(dest,f,prior||'{"active":false}');
  perform set_config('qa.console_method',dest::text,true);
end $$;
reset role;
do $$begin
  if (select count(*) from overback_private.finance_destination_links where destination_id=current_setting('qa.console_method')::uuid
    and overback_private.finance_account_state(subaccount_id)='active')<>1 then raise exception 'link activation';end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$begin
  begin perform public.overback_console_payment_method(null,'{}',null);raise exception 'wrong role';exception when insufficient_privilege then null;end;
end $$;
rollback to console_payments;
release console_payments;
