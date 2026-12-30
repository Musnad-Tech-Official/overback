-- Execute candidate SQL before these assertions, within a transaction.
-- Must run in transaction after candidate DDL; all fixtures rollback.
insert into public.pricing_regions(id,code,name_ar,active) values
 ('34cb0400-0000-4000-8000-000000000001','test_a','منطقة اختبار أ',true),
 ('34cb0400-0000-4000-8000-000000000002','test_b','منطقة اختبار ب',false);
insert into overback_private.exchange_rate_history(region_id,currency_code,yer_per_unit,effective_at,recorded_by) values
 ('34cb0400-0000-4000-8000-000000000001','USD',100,'2026-01-01T00:00:00Z','34cb0400-0000-4000-8000-000000000099'),
 ('34cb0400-0000-4000-8000-000000000001','USD',120,'2026-02-01T00:00:00Z','34cb0400-0000-4000-8000-000000000099'),
 ('34cb0400-0000-4000-8000-000000000002','USD',200,'2026-01-01T00:00:00Z','34cb0400-0000-4000-8000-000000000099');
do $test$ begin
 if (select yer_per_unit from overback_private.exchange_rate_history where region_id='34cb0400-0000-4000-8000-000000000001' and currency_code='USD' and effective_at<='2026-01-15T00:00:00Z' order by effective_at desc limit 1)<>100 then raise exception 'historical lookup failed';end if;
 if (select yer_per_unit from overback_private.exchange_rate_history where region_id='34cb0400-0000-4000-8000-000000000002' and currency_code='USD' order by effective_at desc limit 1)<>200 then raise exception 'region isolation failed';end if;
 begin insert into overback_private.exchange_rate_history(region_id,currency_code,yer_per_unit,effective_at,recorded_by) values ('34cb0400-0000-4000-8000-000000000001','USD',0,now(),'34cb0400-0000-4000-8000-000000000099'); raise exception 'zero rate accepted'; exception when check_violation then null;end;
 begin insert into overback_private.exchange_rate_history(region_id,currency_code,yer_per_unit,effective_at,recorded_by) values ('34cb0400-0000-4000-8000-000000000001','YER',2,now(),'34cb0400-0000-4000-8000-000000000099'); raise exception 'non-unit base rate accepted'; exception when check_violation then null;end;
 begin insert into overback_private.exchange_rate_history(region_id,currency_code,yer_per_unit,effective_at,recorded_by) values ('34cb0400-0000-4000-8000-000000000001','USD',101,'2026-01-01T00:00:00Z','34cb0400-0000-4000-8000-000000000099'); raise exception 'duplicate rate accepted'; exception when unique_violation then null;end;
end $test$;
set local role anon;
do $test$ begin
 if (select count(*) from public.pricing_regions)<>1 then raise exception 'inactive region visible';end if;
 if (select count(*) from public.currencies)<>1 then raise exception 'disabled currencies visible';end if;
 begin perform count(*) from overback_private.exchange_rate_history; raise exception 'anonymous history read allowed';exception when insufficient_privilege then null;end;
 begin update public.pricing_regions set active=true; raise exception 'anonymous region update allowed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
set local role authenticated;
do $test$ begin
 if (select count(*) from public.pricing_regions)<>1 then raise exception 'inactive region visible to customer';end if;
 begin perform count(*) from overback_private.exchange_rate_history;raise exception 'authenticated history read allowed';exception when insufficient_privilege then null;end;
 begin update public.currencies set enabled=true;raise exception 'authenticated currency update allowed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
