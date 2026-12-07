-- Existing clean-cutover cash sale, original receipt must survive.
reset role;
set constraints all deferred;
create temp table qa_pos_return_baseline on commit drop as select b.* from public.inventory_balances b where variant_id='34050000-0000-4000-8000-000000000030';
create temp table qa_pos_return_cash on commit drop as select b.* from overback_private.finance_account_balance((select cash_account_id from overback_private.pos_sales where id=current_setting('qa.pos_sale')::uuid)) b;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare s uuid:=current_setting('qa.pos_sale')::uuid;begin
 begin perform public.overback_receive_pos_return(s,true,'QA denied sales');raise exception 'sales return accepted';exception when insufficient_privilege then null;end;
 if public.overback_pos_return_status(s)->>'status'<>'none' or public.overback_pos_return_status(s)->>'cash_label' is not null then raise exception 'cashier status mismatch';end if;
end$$;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $$declare s uuid:=current_setting('qa.pos_sale')::uuid;k uuid;begin
 begin perform public.overback_pay_pos_return(s,'QA premature');raise exception 'premature cash refund';exception when invalid_parameter_value then if sqlerrm<>'return_not_received' then raise;end if;end;
 k:=public.overback_receive_pos_return(s,true,'QA all items received');
 if public.overback_receive_pos_return(s,true,'QA all items received') is distinct from k then raise exception 'POS return replay';end if;
 begin perform public.overback_receive_pos_return(s,false,'QA changed');raise exception 'POS conflicting receipt';exception when invalid_parameter_value then if sqlerrm<>'return_inspection_conflict' then raise;end if;end;
 if public.overback_pos_return_status(s)->>'status'<>'received' then raise exception 'POS return pending payout missing';end if;
end$$;
set constraints all immediate;
reset role;
do $$begin if not exists(select 1 from public.inventory_balances b join qa_pos_return_baseline q using(variant_id) where b.quantity=q.quantity+2 and b.stock_value_yer=q.stock_value_yer+240) then raise exception 'POS restored stock mismatch';end if;end$$;
set constraints all deferred;
set local role authenticated;
do $$declare s uuid:=current_setting('qa.pos_sale')::uuid;begin
 if public.overback_pay_pos_return(s,'QA cash actually paid')<>'refunded' or public.overback_pay_pos_return(s,'QA cash actually paid')<>'refunded' then raise exception 'POS payout replay';end if;
 if public.overback_pos_return_status(s)->>'status'<>'refunded' or (public.overback_pos_receipt(s)->>'amount')::numeric<>200 then raise exception 'POS original receipt changed';end if;
end$$;
set constraints all immediate;
reset role;
do $$declare s overback_private.pos_sales%rowtype;k uuid;begin
 select * into strict s from overback_private.pos_sales where id=current_setting('qa.pos_sale')::uuid;
 select id into strict k from overback_private.pos_returns where sale_id=s.id;
 if (select count(*) from overback_private.ledger_journals where source_id=k)<>2 or (select coalesce(sum(debit_yer-credit_yer),0) from overback_private.ledger_lines where account_code='2210')<>0 then raise exception 'POS return ledger mismatch';end if;
 if not exists(select 1 from overback_private.finance_account_balance(s.cash_account_id) b cross join qa_pos_return_cash q where b.original_balance=q.original_balance-200 and b.balance_yer=q.balance_yer-25000) then raise exception 'POS cash mismatch';end if;
 if (select sum(stock_value_yer) from public.inventory_balances) is distinct from (select sum(debit_yer-credit_yer) from overback_private.ledger_lines where account_code='1200') then raise exception 'POS stock ledger mismatch';end if;
end$$;
reset role;
