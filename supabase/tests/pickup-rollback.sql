savepoint pickup;
reset role;
set constraints all deferred;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$declare
 owner_claim text:='{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}';
 buyer text:='{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}';
 seller text:='{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}';
 p jsonb:='{"region":"34050000-0000-4000-8000-000000000001","lines":[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":2}]}';
 cfg jsonb:=p||'{"action":"configure","enabled":true,"location":"QA pickup","hours":"09-18"}';
 q jsonb; r jsonb; x jsonb; h jsonb; s jsonb; c text;
begin
 perform set_config('request.jwt.claims',seller,true);
 begin perform public.overback_store_pickup(cfg);raise exception 'seller configure';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',owner_claim,true);
 if public.overback_store_pickup(p||'{"action":"point"}') is not null then raise exception 'unexpected point';end if;
 perform public.overback_store_pickup(cfg);
 if jsonb_array_length(public.overback_store_pickup('{"action":"points"}'))=0 then raise exception 'missing location';end if;
 perform set_config('request.jwt.claims',buyer,true);
 begin perform public.overback_store_pickup('{"action":"queue"}');raise exception 'customer queue';exception when insufficient_privilege then null;end;
 q:=public.overback_store_pickup(p||'{"action":"quote"}');
 r:=p||q||'{"action":"reserve","phone":"777000000"}';
 x:=public.overback_store_pickup(r);
 if x is distinct from public.overback_store_pickup(r) then raise exception 'duplicate';end if;
 begin perform public.overback_store_pickup(x||'{"action":"ready"}');raise exception 'customer ready';exception when insufficient_privilege then null;end;
 perform public.overback_store_pickup(x||'{"action":"cancel"}');
 perform public.overback_store_pickup(jsonb_set(p,'{lines,0,quantity}','12')||'{"action":"quote"}');
 x:=public.overback_store_pickup(r||jsonb_build_object('request',gen_random_uuid()));
 perform set_config('request.jwt.claims',seller,true);
 begin perform public.overback_pos_quote((p->>'region')::uuid,'YER',jsonb_set(p,'{lines,0,quantity}','11')->'lines');raise exception 'oversell';exception when invalid_parameter_value then null;end;
 perform public.overback_store_pickup(x||'{"action":"ready"}');
 if public.overback_store_pickup('{"action":"queue"}')#>>'{0,code}' is not null or public.overback_store_pickup('{"action":"mine"}')<>'[]'::jsonb then raise exception 'disclosure';end if;
 h:=x||jsonb_build_object('action','collect','account',current_setting('qa.cutover_yer'),'amount',q#>>'{quote,total_display}','code','wrong');
 begin perform public.overback_store_pickup(h);raise exception 'bad code';exception when others then if sqlerrm<>'wrong_collection_code' then raise;end if;end;
 perform set_config('request.jwt.claims',buyer,true);
 c:=public.overback_store_pickup('{"action":"mine"}')#>>'{0,code}';
 perform set_config('request.jwt.claims',seller,true);
 h:=h||jsonb_build_object('code',c);
 begin perform public.overback_store_pickup(h||'{"amount":"0"}');raise exception 'bad amount';exception when invalid_parameter_value then null;end;
 s:=public.overback_store_pickup(h);
 if s->>'sale' is null or s is distinct from public.overback_store_pickup(h) then raise exception 'collection replay';end if;
 perform set_config('qa.pickup_amount',h->>'amount',true);
end$$;
reset role;
set constraints all immediate;
do $$begin
 if (select count(*) from overback_private.pos_sales)<>1 or
 (select quantity from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030')<>11 or
 (select original_balance from overback_private.finance_account_balance(current_setting('qa.cutover_yer')::uuid)) is distinct from current_setting('qa.pickup_amount')::numeric
 then raise exception 'pickup reconciliation';end if;
end$$;
rollback to pickup;
release savepoint pickup;
