-- Reuse two verified transfer orders from 11C2; actual authenticated warehouse/courier RPCs.
reset role;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid;begin
 for o in select order_id from qa_transfer_accounting loop
  perform public.overback_change_order(o,'confirm');
  perform public.overback_prepare_order(o,'prepare',null);
  perform public.overback_prepare_order(o,'assign','38000000-0000-4000-8000-000000000020');
  perform public.overback_prepare_order(o,'ready',null);
  begin perform public.overback_dispatch_order(o);raise exception 'sales dispatched order';exception when insufficient_privilege then null;end;
 end loop;
end$$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$declare o uuid;begin
 for o in select order_id from qa_transfer_accounting loop
  if public.overback_dispatch_order(o)<>'out_for_delivery' or public.overback_dispatch_order(o)<>'out_for_delivery' then raise exception 'dispatch retry mismatch';end if;
  begin perform public.overback_return_dispatched_order(o,'QA premature return');raise exception 'premature return accepted';exception when invalid_parameter_value then null;end;
 end loop;
end$$;
reset role;
do $$declare cost numeric; stock numeric; ledger_stock numeric; transit numeric;begin
 if (select count(*) from overback_private.ledger_journals where source_type='stock_dispatch')<>2 then raise exception 'dispatch journal count';end if;
 select sum(s.cost_yer) into cost from overback_private.order_stock_issue_lines s join qa_transfer_accounting q using(order_id);
 select coalesce(sum(debit_yer-credit_yer),0) into transit from overback_private.ledger_lines where account_code='1210';
 select sum(stock_value_yer) into stock from public.inventory_balances;
 select coalesce(sum(debit_yer-credit_yer),0) into ledger_stock from overback_private.ledger_lines where account_code='1200';
 if cost<=0 or transit<>cost or stock<>ledger_stock then raise exception 'dispatch control reconciliation';end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $$declare o uuid;begin
 select order_id into strict o from qa_transfer_accounting where currency_code='SAR';
 if public.overback_record_delivery(o,'delivery_failed','0','QA failed delivery')<>'delivery_failed' then raise exception 'failed delivery not recorded';end if;
end$$;
reset role;
do $$begin
 if exists(select 1 from overback_private.ledger_journals where source_type='stock_return') then raise exception 'failure prematurely restored stock';end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid;begin
 select order_id into strict o from qa_transfer_accounting where currency_code='SAR';
 if public.overback_return_dispatched_order(o,'QA physical return')<>'returned_to_warehouse' or public.overback_return_dispatched_order(o,'QA physical return')<>'returned_to_warehouse' then raise exception 'return retry mismatch';end if;
 begin perform public.overback_return_dispatched_order(o,'QA different reason');raise exception 'return conflict accepted';exception when invalid_parameter_value then null;end;
end$$;
reset role;
do $$declare remain numeric; stock numeric; ledger_stock numeric; transit numeric;begin
 if (select count(*) from overback_private.ledger_journals where source_type='stock_return')<>1 then raise exception 'return journal count';end if;
 if not exists(select 1 from overback_private.ledger_journals r join overback_private.ledger_journals d on d.id=r.reversal_of join qa_transfer_accounting q on q.order_id=r.source_id where q.currency_code='SAR' and r.source_type='stock_return' and d.source_type='stock_dispatch' and d.source_id=r.source_id and d.total_yer=r.total_yer) then raise exception 'return not exact reversal';end if;
 select sum(s.cost_yer) into remain from overback_private.order_stock_issue_lines s join qa_transfer_accounting q using(order_id) where q.currency_code='YER';
 select coalesce(sum(debit_yer-credit_yer),0) into transit from overback_private.ledger_lines where account_code='1210';
 select sum(stock_value_yer) into stock from public.inventory_balances;
 select coalesce(sum(debit_yer-credit_yer),0) into ledger_stock from overback_private.ledger_lines where account_code='1200';
 if remain<=0 or transit<>remain or stock<>ledger_stock then raise exception 'return control reconciliation';end if;
 if (select count(*) from overback_private.ledger_journals where source_type='verified_transfer')<>2 then raise exception 'return altered advances';end if;
 if has_function_privilege('authenticated','overback_private.post_shipment_accounting()','EXECUTE') then raise exception 'shipment posting exposed';end if;
end$$;
set constraints all immediate;
set constraints all deferred;
reset role;
