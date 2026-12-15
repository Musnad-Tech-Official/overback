reset role;
set constraints all deferred;
savepoint qa_supplier_settlement;
-- Local-only deterministic funding, not a production opening balance.
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $test$ declare j uuid; cash uuid:=current_setting('qa.cutover_yer')::uuid; supplier uuid:=current_setting('qa.cutover_payable')::uuid; b record; add_funds numeric;begin
 select * into strict b from overback_private.finance_account_balance(cash);
 add_funds:=greatest(1000-b.balance_yer,1000);
 j:=overback_private.post_journal('qa_supplier_funding',gen_random_uuid(),'QA supplier settlement funding',auth.uid(),jsonb_build_array(jsonb_build_object('account','1100','debit',add_funds,'credit',0),jsonb_build_object('account','3100','debit',0,'credit',add_funds)));
 insert into overback_private.finance_subledger_lines(journal_id,line_no,subaccount_id,currency_code,original_amount,rate_id,yer_per_unit,amount_yer) values(j,1,cash,'YER',add_funds,null,1,add_funds);
 perform set_config('qa.supplier_cash_before',(select balance_yer::text from overback_private.finance_account_balance(cash)),true);
 perform set_config('qa.supplier_debt_before',(select balance_yer::text from overback_private.finance_account_balance(supplier)),true);
end $test$;
set local role authenticated;
do $test$ declare id uuid:=gen_random_uuid();cash uuid:=current_setting('qa.cutover_yer')::uuid;supplier uuid:=current_setting('qa.cutover_payable')::uuid;v uuid:='34050000-0000-4000-8000-000000000030';s jsonb;
begin
 perform public.overback_post_inventory('receive',gen_random_uuid(),jsonb_build_object('supplier_id',current_setting('qa.cutover_supplier'),'supplier_reference','QA-SETTLEMENT-RECEIPT','lines',jsonb_build_array(jsonb_build_object('variant_id',v,'quantity','5','unit_cost_yer','100','lot_code','QA-SETTLE-LOT'))));
 s:=public.overback_supplier_statement(supplier);
 if (s->>'balance_yer')::numeric<>current_setting('qa.supplier_debt_before')::numeric-500 then raise exception 'receipt payable mismatch';end if;
 begin perform public.overback_post_supplier_settlement(gen_random_uuid(),supplier,cash,'999999999999','QA-EXCESS','QA invalid');raise exception 'excess payment accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_post_supplier_settlement(gen_random_uuid(),supplier,current_setting('qa.cutover_sar')::uuid,'1','QA-CURRENCY','QA invalid');raise exception 'cross-currency payment accepted';exception when invalid_parameter_value then null;end;
 if public.overback_post_supplier_settlement(id,supplier,cash,'125.25','qa-pay-1','QA paid')<>id or public.overback_post_supplier_settlement(id,supplier,cash,'125.25','QA-PAY-1','QA paid')<>id then raise exception 'settlement replay';end if;
 begin perform public.overback_post_supplier_settlement(id,supplier,cash,'126','QA-PAY-1','QA paid');raise exception 'conflicting settlement accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_post_supplier_settlement(gen_random_uuid(),supplier,cash,'1','QA-PAY-1','QA duplicate');raise exception 'duplicate reference accepted';exception when unique_violation then null;end;
 s:=public.overback_supplier_statement(supplier);
 if (s->>'balance_yer')::numeric<>current_setting('qa.supplier_debt_before')::numeric-374.75 or not exists(select 1 from jsonb_array_elements(s->'rows') r where r->>'source_id'=id::text and (r->>'debit_yer')::numeric=125.25 and r->>'reference'='QA-PAY-1') then raise exception 'statement mismatch';end if;
 perform set_config('qa.supplier_settlement_id',id::text,true);
end $test$;
set constraints all immediate;
reset role;
do $test$ declare settlement_id uuid:=current_setting('qa.supplier_settlement_id')::uuid;cash uuid:=current_setting('qa.cutover_yer')::uuid;begin
 if (select balance_yer from overback_private.finance_account_balance(cash))<>current_setting('qa.supplier_cash_before')::numeric-125.25 then raise exception 'cash settlement mismatch';end if;
 if (select count(*) from overback_private.ledger_journals where source_type='supplier_settlement' and source_id=settlement_id)<>1 then raise exception 'duplicate journal';end if;
end $test$;
-- Other commercial fixtures reuse this member in different roles. Explicitly isolate the accountant read-only case.
update public.staff_memberships set role='accountant',active=true where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $test$ begin
 perform public.overback_supplier_statement(current_setting('qa.cutover_payable')::uuid);
 begin perform public.overback_post_supplier_settlement(null,null,null,null,null,null);raise exception 'accountant posted payment';exception when insufficient_privilege then null;end;
end $test$;
reset role;
set local role anon;
do $test$ begin
 begin perform public.overback_supplier_statement(null);raise exception 'anonymous statement';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_supplier_settlement;
release savepoint qa_supplier_settlement;
set constraints all deferred;
