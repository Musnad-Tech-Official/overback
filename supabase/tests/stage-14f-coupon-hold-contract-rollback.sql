-- Disposable local CI fixtures only.
reset role;
savepoint qa_coupon_hold;
insert into public.promotion_campaigns(title,code,kind,amount,starts_at,ends_at,max_uses,max_per_customer,preview_enabled,preview_approved_by,preview_approved_at)
values('QA reserved coupon','QAHOLD','percentage',10,now()-interval '1 day',now()+interval '1 hour',1,1,true,'34050000-0000-4000-8000-000000000090',now());
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $test$ declare a uuid;q jsonb;p jsonb;r jsonb;req uuid:=gen_random_uuid();h uuid;lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';before_qty bigint;
begin
 select id into strict a from public.customer_addresses where user_id=auth.uid() and active;
 select quantity into strict before_qty from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030';
 q:=overback_private.checkout_quote(a,'YER',lines);
 p:=overback_private.checkout_coupon_preview(a,'YER',lines,'QAHOLD')->'preview';
 begin perform overback_private.reserve_coupon_checkout(req,a,'YER',lines,q,'QAHOLD',jsonb_set(p,'{net_total_yer}','"1"'));raise exception 'tampered coupon accepted';exception when invalid_parameter_value then null;end;
 if exists(select 1 from overback_private.checkout_holds where request_id=req) then raise exception 'failed quote leaked reservation';end if;
 r:=overback_private.reserve_coupon_checkout(req,a,'YER',lines,q,'QAHOLD',p);h:=(r->>'hold_id')::uuid;
 if r is distinct from overback_private.reserve_coupon_checkout(req,a,'YER',lines,q,'QAHOLD',p) then raise exception 'coupon retry mismatch';end if;
 if (r->'pricing'->>'total_yer')::numeric is distinct from (p->>'net_total_yer')::numeric then raise exception 'coupon snapshot mismatch';end if;
 if (select quantity from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030') is distinct from before_qty then raise exception 'coupon changed physical quantity';end if;
 if not exists(select 1 from overback_private.checkout_allocations where hold_id=h) then raise exception 'stock not reserved';end if;
 begin perform overback_private.place_cod_order(h);raise exception 'ordinary order converted coupon hold';exception when invalid_parameter_value then if sqlerrm<>'coupon_order_conversion_not_ready' then raise;end if;end;
 perform set_config('qa.coupon_hold',h::text,true);
end $test$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $test$ declare a uuid;q jsonb;p jsonb;req uuid:=gen_random_uuid();lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 select id into strict a from public.customer_addresses where user_id=auth.uid() and active;
 q:=overback_private.checkout_quote(a,'YER',lines);p:=overback_private.checkout_coupon_preview(a,'YER',lines,'QAHOLD')->'preview';
 begin perform overback_private.reserve_coupon_checkout(req,a,'YER',lines,q,'QAHOLD',p);raise exception 'coupon cap exceeded';exception when invalid_parameter_value then if sqlerrm<>'coupon_capacity_exhausted' then raise;end if;end;
 if exists(select 1 from overback_private.checkout_holds where request_id=req) then raise exception 'capacity denial leaked stock hold';end if;
 if overback_private.release_checkout(current_setting('qa.coupon_hold')::uuid) then raise exception 'cross customer release';end if;
end $test$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $test$ begin
 if not overback_private.release_checkout(current_setting('qa.coupon_hold')::uuid) then raise exception 'coupon release failed';end if;
end $test$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $test$ declare a uuid;q jsonb;p jsonb;r jsonb;lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 select id into strict a from public.customer_addresses where user_id=auth.uid() and active;
 q:=overback_private.checkout_quote(a,'YER',lines);p:=overback_private.checkout_coupon_preview(a,'YER',lines,'QAHOLD')->'preview';
 r:=overback_private.reserve_coupon_checkout(gen_random_uuid(),a,'YER',lines,q,'QAHOLD',p);
 if r->>'active' is distinct from 'true' then raise exception 'released capacity not reusable';end if;
 if not overback_private.release_checkout((r->>'hold_id')::uuid) then raise exception 'second release failed';end if;
end $test$;
set local role authenticated;
do $test$ begin
 begin perform overback_private.reserve_coupon_checkout(null,null,null,null,null,null,null);raise exception 'private coupon reserve exposed';exception when insufficient_privilege then null;end;
 begin perform count(*) from overback_private.coupon_checkout_holds;raise exception 'private coupon holds exposed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_coupon_hold;
release savepoint qa_coupon_hold;
