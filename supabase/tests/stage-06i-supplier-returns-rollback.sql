reset role;
set constraints all deferred;
savepoint qa_supplier_return;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $test$ declare p uuid:=gen_random_uuid();req uuid:=gen_random_uuid();r uuid;l uuid;v uuid:='34050000-0000-4000-8000-000000000030'; before_qty bigint; after_qty bigint;
begin
 select quantity into before_qty from public.inventory_balances where variant_id=v;
 r:=(public.overback_post_inventory('receive',req,jsonb_build_object('supplier_id',current_setting('qa.cutover_supplier'),'supplier_reference','QA-SUPPLIER-RETURN-IN','lines',jsonb_build_array(jsonb_build_object('variant_id',v,'quantity','4','unit_cost_yer','100.25','lot_code','QA-SUPPLIER-RETURN-LOT'))))->>'receipt_id')::uuid;
 select id into strict l from public.inventory_lots where receipt_id=r;
 begin perform public.overback_post_supplier_return(p,r,l,5,'4','QA-CR-OVER','QA excess');raise exception 'excess return accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_post_supplier_return(p,r,l,1,'3','QA-CR-STALE','QA stale');raise exception 'stale return accepted';exception when serialization_failure then null;end;
 if public.overback_post_supplier_return(p,r,l,2,'4','QA-CR-1','QA confirmed')<>p or public.overback_post_supplier_return(p,r,l,2,'4','QA-CR-1','QA confirmed')<>p then raise exception 'return replay';end if;
 begin perform public.overback_post_supplier_return(p,r,l,1,'4','QA-CR-1','QA confirmed');raise exception 'conflicting return accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_post_supplier_return(p,r,l,2,'2','QA-CR-1','QA confirmed');raise exception 'different expected quantity accepted';exception when invalid_parameter_value then null;end;
 select quantity into after_qty from public.inventory_balances where variant_id=v;
 if after_qty<>before_qty+2 or (select quantity from public.inventory_lots where id=l)<>2 or (select total_yer from public.purchase_receipts where id=r)<>401 then raise exception 'stock or receipt mismatch';end if;
 if (public.overback_supplier_return_page(r)->'rows'->0->>'credit_yer')::numeric<>200.5 then raise exception 'credit view mismatch';end if;
 perform set_config('qa.supplier_return_id',p::text,true);
end $test$;
set constraints all immediate;
reset role;
do $test$ declare p uuid:=current_setting('qa.supplier_return_id')::uuid;j uuid;cost numeric;begin
 select journal_id,stock_cost_yer into strict j,cost from overback_private.supplier_returns where id=p;
 if not exists(select 1 from overback_private.ledger_lines l join overback_private.finance_subledger_lines s using(journal_id,line_no) where l.journal_id=j and l.account_code='2100' and l.debit_yer=200.5 and s.subaccount_id=current_setting('qa.cutover_payable')::uuid and s.amount_yer=200.5) then raise exception 'missing supplier debit';end if;
 if (select count(*) from public.inventory_movements where request_id=p and kind='supplier_return' and quantity_delta=-2 and value_delta_yer=-cost)<>1 then raise exception 'missing stock movement';end if;
 if (select coalesce(sum(stock_value_yer),0) from public.inventory_balances)<>(select coalesce(sum(debit_yer-credit_yer),0) from overback_private.ledger_lines where account_code='1200') then raise exception 'stock ledger mismatch';end if;
end $test$;
set local role anon;
do $test$ begin
 begin perform public.overback_post_supplier_return(null,null,null,null,null,null,null);raise exception 'anon return accepted';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_supplier_return;
release savepoint qa_supplier_return;
set constraints all deferred;
