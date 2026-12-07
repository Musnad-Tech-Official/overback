-- Local-only full purchasing lifecycle with accounting enabled, no production data.
reset role;
set constraints all deferred;
savepoint qa_purchase_to_settlement;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $test$ declare j uuid; cash uuid:=current_setting('qa.cutover_yer')::uuid; supplier uuid:=current_setting('qa.cutover_payable')::uuid; funds numeric;begin
 select greatest(1000-balance_yer,1000) into funds from overback_private.finance_account_balance(cash);
 j:=overback_private.post_journal('qa_purchase_funding',gen_random_uuid(),'QA purchase lifecycle funding',auth.uid(),jsonb_build_array(jsonb_build_object('account','1100','debit',funds,'credit',0),jsonb_build_object('account','3100','debit',0,'credit',funds)));
 insert into overback_private.finance_subledger_lines(journal_id,line_no,subaccount_id,currency_code,original_amount,rate_id,yer_per_unit,amount_yer) values(j,1,cash,'YER',funds,null,1,funds);
 perform set_config('qa.purchase_debt',(select balance_yer::text from overback_private.finance_account_balance(supplier)),true);
 perform set_config('qa.purchase_cash',(select balance_yer::text from overback_private.finance_account_balance(cash)),true);
 perform set_config('qa.purchase_qty',(select quantity::text from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030'),true);
end $test$;
set local role authenticated;
do $test$ declare plan_id uuid:=gen_random_uuid(); revision_id uuid:=gen_random_uuid(); req1 uuid:=gen_random_uuid(); req2 uuid:=gen_random_uuid(); return_id uuid:=gen_random_uuid(); settlement_id uuid:=gen_random_uuid(); r1 uuid;r2 uuid;lot uuid; v uuid:='34050000-0000-4000-8000-000000000030'; s uuid:=current_setting('qa.cutover_supplier')::uuid; aid uuid:=current_setting('qa.cutover_payable')::uuid; cash uuid:=current_setting('qa.cutover_yer')::uuid; lines jsonb; next_lines jsonb; statement jsonb; plan_row jsonb; history jsonb;
begin
 perform public.overback_purchase_plan_create(plan_id,s,'QA purchase lifecycle',jsonb_build_array(jsonb_build_object('variant_id',v,'quantity','5','unit_cost_yer','100')));
 perform public.overback_purchase_plan_decide(plan_id,'approved','QA approve');
 lines:=jsonb_build_array(jsonb_build_object('variant_id',v,'quantity','2','lot_code','QA-LIFE-A','expires_on',null));
 r1:=public.overback_receive_purchase_plan(plan_id,req1,'QA-LIFE-RECEIPT-A',lines);
 perform public.overback_revise_purchase_plan_cost(revision_id,plan_id,v,null,'125.25','QA revised cost');
 next_lines:=jsonb_build_array(jsonb_build_object('variant_id',v,'quantity','1','lot_code','QA-LIFE-B','expires_on',null,'cost_revision',revision_id));
 r2:=public.overback_receive_purchase_plan(plan_id,req2,'QA-LIFE-RECEIPT-B',next_lines);
 if public.overback_close_purchase_plan(plan_id,'QA close remainder') is distinct from 'closed' then raise exception 'closure failed';end if;
 if public.overback_receive_purchase_plan(plan_id,req1,'QA-LIFE-RECEIPT-A',lines) is distinct from r1 then raise exception 'receipt replay failed after closure';end if;
 begin perform public.overback_receive_purchase_plan(plan_id,gen_random_uuid(),'QA-LIFE-RECEIPT-C',next_lines);raise exception 'receipt after closure accepted';exception when serialization_failure then null;end;
 select x into strict plan_row from jsonb_array_elements(public.overback_purchase_plan_page()) x where x->>'id'=plan_id::text;
 if plan_row->>'closed_at' is null or (plan_row->'lines'->0->>'received_quantity')::int is distinct from 3 then raise exception 'purchase plan lifecycle view mismatch';end if;
 history:=public.overback_purchase_plan_history(plan_id);
 if (history->>'original_total_yer')::numeric is distinct from 500::numeric or (history->>'received_total_yer')::numeric is distinct from 325.25::numeric or jsonb_array_length(history->'receipts') is distinct from 2 or jsonb_array_length(history->'revisions') is distinct from 1 or history->>'closed_at' is null then raise exception 'history header or rows mismatch';end if;
 if (history->'revisions'->0->>'new_cost')::numeric is distinct from 125.25::numeric or history->'revisions'->0->>'note' is distinct from 'QA revised cost' then raise exception 'revision history mismatch';end if;
 if public.overback_purchase_plan_history(gen_random_uuid()) is not null then raise exception 'missing plan history';end if;
 if jsonb_array_length(public.overback_purchase_plan_history(plan_id,1,1)->'receipts')<>0 then raise exception 'receipt pagination mismatch';end if;
 select id into strict lot from public.inventory_lots where receipt_id=r1;
 perform public.overback_post_supplier_return(return_id,r1,lot,1,'2','QA-LIFE-CREDIT','QA supplier confirmed');
 perform public.overback_post_supplier_settlement(settlement_id,aid,cash,'100','QA-LIFE-PAY','QA confirmed payment');
 statement:=public.overback_supplier_statement(aid);
 if (statement->>'balance_yer')::numeric is distinct from current_setting('qa.purchase_debt')::numeric-125.25 then raise exception 'net supplier payable mismatch';end if;
 if (select total_yer from public.purchase_receipts where id=r1) is distinct from 200::numeric or (select total_yer from public.purchase_receipts where id=r2) is distinct from 125.25::numeric then raise exception 'original invoices changed';end if;
 if (select quantity from public.inventory_balances where variant_id=v) is distinct from current_setting('qa.purchase_qty')::bigint+2 then raise exception 'physical stock mismatch';end if;
 perform set_config('qa.purchase_r1',r1::text,true);perform set_config('qa.purchase_r2',r2::text,true);perform set_config('qa.purchase_return',return_id::text,true);perform set_config('qa.purchase_settlement',settlement_id::text,true);
end $test$;
set constraints all immediate;
reset role;
do $test$ declare cash uuid:=current_setting('qa.cutover_yer')::uuid;begin
 if (select balance_yer from overback_private.finance_account_balance(cash)) is distinct from current_setting('qa.purchase_cash')::numeric-100 then raise exception 'funding balance mismatch';end if;
 if (select count(*) from overback_private.ledger_journals j where (j.source_type='inventory_receipt' and j.source_id in (current_setting('qa.purchase_r1')::uuid,current_setting('qa.purchase_r2')::uuid)) or (j.source_type='supplier_return' and j.source_id=current_setting('qa.purchase_return')::uuid) or (j.source_type='supplier_settlement' and j.source_id=current_setting('qa.purchase_settlement')::uuid))<>4 then raise exception 'missing or duplicate lifecycle journals';end if;
 if (select coalesce(sum(stock_value_yer),0) from public.inventory_balances) is distinct from (select coalesce(sum(debit_yer-credit_yer),0) from overback_private.ledger_lines where account_code='1200') then raise exception 'inventory ledger mismatch';end if;
end $test$;
set local role anon;
do $test$ begin
 begin perform public.overback_purchase_plan_history(null);raise exception 'anonymous history exposed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_purchase_to_settlement;
release savepoint qa_purchase_to_settlement;
set constraints all deferred;
