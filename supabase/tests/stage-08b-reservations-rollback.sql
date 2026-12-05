-- Isolated CI fixtures, no business seed. The previous tests left 8 units in A, 5 in B.
update public.inventory_lots set expires_on=case when lot_code='B' then (now() at time zone 'Asia/Aden')::date+5 else null end;
create temporary table qa_holds(hold_id uuid, owner_id uuid);
grant select,insert on qa_holds to authenticated;
insert into auth.users(id,email,email_confirmed_at,is_anonymous) values('38000000-0000-4000-8000-000000000020','hold-qa@example.invalid',now(),false);
insert into auth.sessions(id,user_id) values('38000000-0000-4000-8000-000000000021','38000000-0000-4000-8000-000000000020');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $test$
declare a uuid;q jsonb;r jsonb;r2 jsonb;lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":6}]';
begin
 select id into strict a from public.customer_addresses where active;
 q:=public.overback_checkout_quote(a,'YER',lines);
 begin perform public.overback_reserve_checkout('39000000-0000-4000-8000-000000000001',a,'YER',lines,jsonb_set(q,'{total_yer}','"1"'));raise exception 'tampered quote accepted';exception when invalid_parameter_value then null;end;
 r:=public.overback_reserve_checkout('39000000-0000-4000-8000-000000000001',a,'YER',lines,q);
 r2:=public.overback_reserve_checkout('39000000-0000-4000-8000-000000000001',a,'YER',lines,q);
 if r<>r2 or r is distinct from public.overback_active_checkout() or r->>'active'<>'true' then raise exception 'idempotency failed';end if;
 begin perform public.overback_reserve_checkout('39000000-0000-4000-8000-000000000002',a,'YER',lines,q);raise exception 'second active hold accepted';exception when invalid_parameter_value then null;end;
 insert into qa_holds values((r->>'hold_id')::uuid,auth.uid());
 begin perform count(*) from overback_private.checkout_allocations;raise exception 'private allocations exposed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
do $test$ begin
 if (select a.quantity from overback_private.checkout_allocations a join public.inventory_lots l on l.id=a.lot_id where l.lot_code='B')<>5
 or (select a.quantity from overback_private.checkout_allocations a join public.inventory_lots l on l.id=a.lot_id where l.lot_code='A')<>1 then raise exception 'FEFO failed';end if;
 if (select quantity from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030')<>13 then raise exception 'hold changed physical stock';end if;
end $test$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $test$ declare lot uuid;begin
 select id into strict lot from public.inventory_lots where lot_code='B';
 begin perform public.overback_post_inventory('damage','39000000-0000-4000-8000-000000000003',jsonb_build_object('lot_id',lot,'expected_quantity','5','counted_quantity','4','reason','QA reserved'));raise exception 'reserved stock damaged';exception when invalid_parameter_value then null;end;
end $test$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $test$ declare a uuid;h uuid;q jsonb;r jsonb;lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":7}]';begin
 select hold_id into strict h from qa_holds;
 if public.overback_active_checkout() is not null then raise exception 'other customer hold visible';end if;
 if public.overback_release_checkout(h) then raise exception 'cross-customer release accepted';end if;
 insert into public.customer_addresses(area_id,recipient,phone,details) values('38000000-0000-4000-8000-000000000001','QA 2','777000001','QA address') returning id into a;
 begin perform public.overback_checkout_quote(a,'YER','[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":8}]');raise exception 'oversold quantity quoted';exception when invalid_parameter_value then null;end;
 q:=public.overback_checkout_quote(a,'YER',lines);
 r:=public.overback_reserve_checkout('39000000-0000-4000-8000-000000000004',a,'YER',lines,q);
 insert into qa_holds values((r->>'hold_id')::uuid,auth.uid());
end $test$;
reset role;
set local role anon;
do $test$ begin
 if exists(select 1 from public.catalog_offers where variant_id='34050000-0000-4000-8000-000000000030' and in_stock) then raise exception 'held stock advertised';end if;
 begin perform public.overback_release_checkout(null);raise exception 'anonymous release accepted';exception when insufficient_privilege then null;end;
end $test$;
reset role;
-- Simulate expiry without waiting; only fixtures in the rolled-back CI transaction.
update overback_private.checkout_holds set created_at=statement_timestamp()-interval '20 minutes',expires_at=statement_timestamp()-interval '1 minute' where user_id='38000000-0000-4000-8000-000000000020';
set local role anon;
do $test$ begin
 if not exists(select 1 from public.catalog_offers where variant_id='34050000-0000-4000-8000-000000000030' and in_stock) then raise exception 'expired hold not released';end if;
end $test$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $test$ declare h uuid;a uuid;q jsonb;begin
 select hold_id into strict h from qa_holds where owner_id=auth.uid();
 if not public.overback_release_checkout(h) or not public.overback_release_checkout(h) then raise exception 'release not idempotent';end if;
 if public.overback_active_checkout() is not null then raise exception 'released hold still active';end if;
 select id into strict a from public.customer_addresses where active;
 q:=public.overback_checkout_quote(a,'YER','[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":13}]');
 if q->>'total_yer'<>'163000' then raise exception 'released quantities unavailable';end if;
end $test$;
reset role;
