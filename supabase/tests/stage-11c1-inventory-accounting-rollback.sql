-- Local-only rollback fixture. No production cutover grant or row.
reset role;
do $$begin
 if exists(select 1 from overback_private.accounting_cutover) then raise exception 'migration enabled accounting';end if;
 if has_table_privilege('authenticated','overback_private.accounting_cutover','INSERT') or has_function_privilege('authenticated','overback_private.post_inventory_accounting()','EXECUTE') then raise exception 'accounting activation exposed';end if;
end$$;
-- Explicit local cutover for inventory-only testing. Other commercial paths remain unqualified.
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $$declare aid uuid;begin
 select id into aid from overback_private.finance_subaccounts where supplier_id=current_setting('qa.opening_supplier_id')::uuid and currency_code='YER';
 if aid is null then raise exception 'missing payable fixture';end if;
 perform overback_private.change_finance_account_state(gen_random_uuid(),aid,'active','QA activate supplier');
 insert into overback_private.accounting_cutover(opening_proposal_id,enabled_by) values(current_setting('qa.posting_id')::uuid,auth.uid());
end$$;
set local role authenticated;
do $$declare payload jsonb; req uuid:=gen_random_uuid(); rec jsonb; lot uuid; adjustment uuid:=gen_random_uuid(); supplier uuid; missing_req uuid:=gen_random_uuid(); bad_payload jsonb; no_change uuid:=gen_random_uuid();begin
 payload:=jsonb_build_object('supplier_id',current_setting('qa.opening_supplier_id'),'supplier_reference','QA-11C1-RECEIPT','lines',jsonb_build_array(jsonb_build_object('variant_id','34050000-0000-4000-8000-000000000030','quantity',2,'unit_cost_yer','12.3456','lot_code','QA-11C1-LOT')));
 rec:=public.overback_post_inventory('receive',req,payload);
 if rec is distinct from public.overback_post_inventory('receive',req,payload) then raise exception 'receipt replay mismatch';end if;
 select id into lot from public.inventory_lots where receipt_id=(rec->>'receipt_id')::uuid;
 if lot is null then raise exception 'missing receipt lot';end if;
 perform public.overback_post_inventory('stocktake',no_change,jsonb_build_object('lot_id',lot,'expected_quantity',2,'counted_quantity',2,'reason','QA no change'));
 perform public.overback_post_inventory('damage',adjustment,jsonb_build_object('lot_id',lot,'expected_quantity',2,'counted_quantity',1,'reason','QA damaged item'));
 insert into public.inventory_suppliers(name_ar) values('QA supplier without account') returning id into supplier;
 bad_payload:=jsonb_set(jsonb_set(payload,'{supplier_id}',to_jsonb(supplier)),'{supplier_reference}','"QA-11C1-MISSING"');
 begin perform public.overback_post_inventory('receive',missing_req,bad_payload);raise exception 'unmapped supplier receipt accepted';exception when invalid_parameter_value then
  if sqlerrm<>'supplier_finance_account_required' then raise;end if;
 end;
 if exists(select 1 from public.purchase_receipts where request_id=missing_req) then raise exception 'failed receipt left data';end if;
 perform set_config('qa.inventory_accounting_receipt',rec->>'receipt_id',true);
 perform set_config('qa.inventory_accounting_adjustment',adjustment::text,true);
 perform set_config('qa.inventory_accounting_missing',missing_req::text,true);
 perform set_config('qa.inventory_accounting_nochange',no_change::text,true);
end$$;
reset role;
do $$declare jid uuid; adjustment_jid uuid; delta numeric; stock numeric; ledger_stock numeric;begin
 select id into jid from overback_private.ledger_journals where source_type='inventory_receipt' and source_id=current_setting('qa.inventory_accounting_receipt')::uuid;
 if jid is null or not exists(select 1 from overback_private.ledger_lines where journal_id=jid and account_code='1200' and debit_yer=24.6912) or not exists(select 1 from overback_private.finance_subledger_lines s join overback_private.ledger_lines l using(journal_id,line_no) where s.journal_id=jid and s.original_amount=24.6912 and s.amount_yer=24.6912 and l.account_code='2100' and l.credit_yer=24.6912) then raise exception 'purchase journal mismatch';end if;
 select id into adjustment_jid from overback_private.ledger_journals where source_type='inventory_adjustment' and source_id=current_setting('qa.inventory_accounting_adjustment')::uuid;
 select -value_delta_yer into delta from public.inventory_movements where request_id=current_setting('qa.inventory_accounting_adjustment')::uuid;
 if delta<=0 or adjustment_jid is null or not exists(select 1 from overback_private.ledger_lines where journal_id=adjustment_jid and account_code='5200' and debit_yer=delta) then raise exception 'adjustment journal mismatch';end if;
 if exists(select 1 from overback_private.inventory_requests where request_id=current_setting('qa.inventory_accounting_missing')::uuid) or exists(select 1 from overback_private.ledger_journals where source_id=current_setting('qa.inventory_accounting_nochange')::uuid) then raise exception 'failed or no-op event posted';end if;
 select coalesce(sum(stock_value_yer),0) into stock from public.inventory_balances;
 select coalesce(sum(debit_yer-credit_yer),0) into ledger_stock from overback_private.ledger_lines where account_code='1200';
 if stock<>ledger_stock then raise exception 'inventory control not reconciled';end if;
end$$;
set constraints all immediate;
set constraints all deferred;
reset role;
