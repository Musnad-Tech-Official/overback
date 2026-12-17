-- Online COD order after stock issue and before courier confirmation.
reset role;
set constraints all deferred;
create temp table qa_partial_stock on commit drop as select * from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030';
create temp table qa_partial_online(id uuid);
grant select,insert on qa_partial_online to authenticated;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare o uuid;a uuid;q jsonb;h uuid;ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":3}]';begin
 select id into strict a from public.customer_addresses where active;
 q:=public.overback_checkout_quote(a,'SAR',ls);
 h:=(public.overback_reserve_checkout(gen_random_uuid(),a,'SAR',ls,q)->>'hold_id')::uuid;
 o:=public.overback_place_cod_order(h);insert into qa_partial_online values(o);
 if jsonb_array_length(public.overback_my_partial_return_options(o))<>0 then raise exception 'undelivered partial options';end if;
end$$;
reset role;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid:=(select id from qa_partial_online);begin
 perform public.overback_change_order(o,'confirm');perform public.overback_prepare_order(o,'prepare',null);perform public.overback_prepare_order(o,'assign','12e30000-0000-4000-8000-000000000020');perform public.overback_prepare_order(o,'ready',null);
end$$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$begin perform public.overback_dispatch_order((select id from qa_partial_online));end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
