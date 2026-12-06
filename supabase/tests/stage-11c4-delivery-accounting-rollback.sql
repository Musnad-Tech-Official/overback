-- 11C4 local rollback only. 11C3 left one paid YER order in transit, SAR returned.
reset role;
create temporary table qa_cod_accounting(order_id uuid);
grant select,insert on qa_cod_accounting to authenticated;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare a uuid;q jsonb;r jsonb;o uuid;lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 select id into strict a from public.customer_addresses where active;
 q:=public.overback_checkout_quote(a,'SAR',lines);
 r:=public.overback_reserve_checkout(gen_random_uuid(),a,'SAR',lines,q);
 o:=public.overback_place_cod_order((r->>'hold_id')::uuid);
 insert into qa_cod_accounting values(o);
end$$;
reset role;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid;begin
 select order_id into strict o from qa_cod_accounting;
 perform public.overback_change_order(o,'confirm');
 perform public.overback_prepare_order(o,'prepare',null);
 perform public.overback_prepare_order(o,'assign','38000000-0000-4000-8000-000000000020');
 perform public.overback_prepare_order(o,'ready',null);
end$$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$declare o uuid;begin select order_id into strict o from qa_cod_accounting;perform public.overback_dispatch_order(o);end$$;
reset role;
do $$begin
 if exists(select 1 from overback_private.ledger_journals where source_type='order_delivery') then raise exception 'dispatch or failure recognized revenue';end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $$declare o uuid;paid uuid;amt text;begin
 select order_id into strict o from qa_cod_accounting;
 select order_id into strict paid from qa_transfer_accounting where currency_code='YER';
 select q->>'due_at_delivery' into strict amt from jsonb_array_elements(public.overback_courier_queue(0)) q where q->>'order_id'=o::text;
 begin perform public.overback_record_delivery(o,'delivered','0','QA wrong COD');raise exception 'wrong COD accepted';exception when invalid_parameter_value then null;end;
 if public.overback_record_delivery(o,'delivered',amt,'QA SAR delivered')<>'delivered' or public.overback_record_delivery(o,'delivered',amt,'QA SAR delivered')<>'delivered' then raise exception 'COD retry mismatch';end if;
 if public.overback_record_delivery(paid,'delivered','0','QA paid delivered')<>'delivered' or public.overback_record_delivery(paid,'delivered','0','QA paid delivered')<>'delivered' then raise exception 'prepaid retry mismatch';end if;
end$$;
reset role;
do $$declare o uuid;paid uuid;failed uuid;v record;cost numeric;stock numeric;ledger_stock numeric;transit numeric;due numeric;advance numeric;begin
 select order_id into strict o from qa_cod_accounting;
 select order_id into strict paid from qa_transfer_accounting where currency_code='YER';
 select order_id into strict failed from qa_transfer_accounting where currency_code='SAR';
 if (select count(*) from overback_private.ledger_journals where source_type='order_delivery')<>2 then raise exception 'delivery journal count';end if;
 if exists(select 1 from overback_private.ledger_journals where source_type='order_delivery' and source_id=failed) or exists(select 1 from overback_private.courier_collections where order_id in (paid,failed)) then raise exception 'invalid delivery revenue or collection';end if;
 select * into strict v from overback_private.delivery_accounting_values(o);
 if not exists(select 1 from overback_private.courier_collections c join public.customer_orders x on x.id=c.order_id where c.order_id=o and c.currency_code='SAR' and c.amount=x.total_display and c.amount_yer=round(x.total_display*(x.quote->>'yer_per_unit')::numeric,6)) then raise exception 'foreign COD snapshot mismatch';end if;
 if not exists(select 1 from overback_private.ledger_journals j join overback_private.ledger_lines l on l.journal_id=j.id where j.source_type='order_delivery' and j.source_id=o and l.account_code='1120' and l.debit_yer=v.total_value) then raise exception 'COD custody mismatch';end if;
 if not exists(select 1 from overback_private.ledger_journals j join overback_private.ledger_lines l on l.journal_id=j.id join public.customer_orders x on x.id=j.source_id where j.source_type='order_delivery' and j.source_id=paid and l.account_code='2200' and l.debit_yer=x.total_display) then raise exception 'paid advance consumption mismatch';end if;
 if exists(select 1 from overback_private.ledger_journals j where j.source_type='order_delivery' and (select coalesce(sum(l.credit_yer),0) from overback_private.ledger_lines l where l.journal_id=j.id and l.account_code in ('4100','4110'))<>(select v2.total_value from overback_private.delivery_accounting_values(j.source_id) v2)) then raise exception 'revenue total mismatch';end if;
 select sum(s.cost_yer) into cost from overback_private.order_stock_issue_lines s where s.order_id in(o,paid);
 if cost<>(select coalesce(sum(debit_yer-credit_yer),0) from overback_private.ledger_lines where account_code='5100') then raise exception 'COGS mismatch';end if;
 select coalesce(sum(debit_yer-credit_yer),0) into transit from overback_private.ledger_lines where account_code='1210';
 select coalesce(sum(stock_value_yer),0) into stock from public.inventory_balances;
 select coalesce(sum(debit_yer-credit_yer),0) into ledger_stock from overback_private.ledger_lines where account_code='1200';
 select coalesce(sum(debit_yer-credit_yer),0) into due from overback_private.ledger_lines where account_code='1120';
 select coalesce(sum(credit_yer-debit_yer),0) into advance from overback_private.ledger_lines where account_code='2200';
 if transit<>0 or stock<>ledger_stock or due<>v.total_value or advance<>(select v3.total_value from overback_private.delivery_accounting_values(failed) v3) then raise exception 'delivery control reconciliation';end if;
 if has_function_privilege('authenticated','overback_private.delivery_journal_lines(uuid)','EXECUTE') or has_function_privilege('authenticated','overback_private.post_delivery_accounting()','EXECUTE') then raise exception 'delivery accounting exposed';end if;
end$$;
set constraints all immediate;
set constraints all deferred;
reset role;
