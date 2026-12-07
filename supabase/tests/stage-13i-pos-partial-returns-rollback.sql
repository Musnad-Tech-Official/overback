reset role;
set constraints all deferred;
create temp table qa_pos_partial_base on commit drop as select * from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030';
create temp table qa_pos_partial_cash on commit drop as select * from overback_private.finance_account_balance(current_setting('qa.cutover_sar')::uuid);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $$declare s uuid:='13a90000-0000-4000-8000-000000000001';q jsonb;ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":3}]';begin
 q:=public.overback_pos_quote('34050000-0000-4000-8000-000000000001','SAR',ls);
 perform public.overback_post_pos_sale(s,'34050000-0000-4000-8000-000000000001','SAR',ls,q,current_setting('qa.cutover_sar')::uuid,q->>'total_display');
end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
set local role authenticated;
do $$declare s uuid:='13a90000-0000-4000-8000-000000000001';k uuid;ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":2}]';lots jsonb;begin
 lots:=jsonb_build_array(jsonb_build_object('lot_id',public.overback_pos_return_lots(s)->0->>'lot_id','quantity',1));
 begin perform public.overback_receive_pos_partial_return(s,jsonb_set(ls,'{0,quantity}','4'),lots,'QA excess');raise exception 'excess POS selection accepted';exception when invalid_parameter_value then if sqlerrm<>'return_quantity_exceeded' then raise;end if;end;
 begin perform public.overback_receive_pos_partial_return(s,ls,jsonb_set(lots,'{0,quantity}','3'),'QA excess');raise exception 'excess POS lot accepted';exception when invalid_parameter_value then if sqlerrm<>'return_quantity_exceeded' then raise;end if;end;
 k:=public.overback_receive_pos_partial_return(s,ls,lots,'QA mixed condition');
 if public.overback_receive_pos_partial_return(s,ls,lots,'QA mixed condition') is distinct from k then raise exception 'POS partial replay';end if;
 begin perform public.overback_receive_pos_return(s,true,'QA mixed condition');raise exception 'full alias accepted';exception when invalid_parameter_value then if sqlerrm<>'return_inspection_conflict' then raise;end if;end;
 if (public.overback_pos_return_status(s)->>'amount')::numeric<>200 then raise exception 'partial payout amount';end if;
end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
set local role authenticated;
do $$declare s uuid:='13a90000-0000-4000-8000-000000000001';begin
 if public.overback_pay_pos_return(s,'QA paid 200')<>'refunded' or public.overback_pay_pos_return(s,'QA paid 200')<>'refunded' then raise exception 'partial payout replay';end if;
 if (public.overback_pos_receipt(s)->>'amount')::numeric<>300 then raise exception 'original receipt changed';end if;
end$$;
set constraints all immediate;
reset role;
do $$begin
 if not exists(select 1 from public.inventory_balances b join qa_pos_partial_base q using(variant_id) where b.quantity=q.quantity-2 and b.stock_value_yer=q.stock_value_yer-240) then raise exception 'POS partial stock mismatch';end if;
 if not exists(select 1 from overback_private.finance_account_balance(current_setting('qa.cutover_sar')::uuid) b cross join qa_pos_partial_cash q where b.original_balance=q.original_balance+100 and b.balance_yer=q.balance_yer+12500) then raise exception 'POS partial cash mismatch';end if;
 if (select coalesce(sum(debit_yer-credit_yer),0) from overback_private.ledger_lines where account_code='2210')<>0 then raise exception 'POS payable residual';end if;
end$$;
