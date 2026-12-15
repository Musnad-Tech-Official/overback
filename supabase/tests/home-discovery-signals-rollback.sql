-- Run inside the disposable hosted-upgrade replay, after catalog fixture and candidate proposal.
savepoint home_discovery_signals;
reset role;
do $test$
declare v uuid; r uuid; p numeric; rows jsonb;
begin
 if has_table_privilege('anon','overback_private.catalog_price_observations','SELECT') or has_table_privilege('authenticated','overback_private.catalog_price_observations','SELECT') then raise exception 'private observation data exposed';end if;
 if has_function_privilege('anon','overback_private.observe_catalog_price()','EXECUTE') then raise exception 'trigger callable';end if;
 select variant_id,region_id,price_yer into strict v,r,p from public.catalog_prices where variant_id='34050000-0000-4000-8000-000000000030' and region_id='34050000-0000-4000-8000-000000000001';
 if p<4 then raise exception 'fixture price too low';end if;
 if public.overback_home_price_reductions(r) <> '[]'::jsonb then raise exception 'fabricated previous price on installation';end if;
 update public.catalog_prices set price_yer=p-1 where variant_id=v and region_id=r;
 if public.overback_home_price_reductions(r) <> '[]'::jsonb then raise exception 'short-lived price advertised';end if;
 update overback_private.catalog_price_observations set observed_since=statement_timestamp()-interval '2 days' where variant_id=v and region_id=r;
 update public.catalog_prices set price_yer=p-2 where variant_id=v and region_id=r;
 rows:=public.overback_home_price_reductions(r);
 if not rows @> jsonb_build_array(jsonb_build_object('variant_id',v,'previous_yer',(p-1)::text,'current_yer',(p-2)::text)) then raise exception 'qualified price reduction missing';end if;
 update public.catalog_prices set price_yer=p where variant_id=v and region_id=r;
 if public.overback_home_price_reductions(r) <> '[]'::jsonb then raise exception 'expired comparison retained after increase';end if;
end $test$;
set local role anon;
do $test$ begin
 if public.overback_home_bestsellers('00000000-0000-4000-8000-000000000000') <> '[]'::jsonb then raise exception 'unknown region leaked ranks';end if;
 if public.overback_home_price_reductions('34050000-0000-4000-8000-000000000002') <> '[]'::jsonb then raise exception 'disabled region leaked prices';end if;
 begin perform count(*) from overback_private.catalog_price_observations;raise exception 'private history read allowed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint home_discovery_signals;
release savepoint home_discovery_signals;
