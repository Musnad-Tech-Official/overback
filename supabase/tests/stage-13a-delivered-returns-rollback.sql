-- Local only: complete paid delivery, then full COD return and refund.
reset role;
set constraints all deferred;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare k uuid:='12e40000-0000-4000-8000-000000000001';c uuid:='12e30000-0000-4000-8000-000000000020';begin
 if public.overback_change_order(k,'confirm')<>'confirmed' or public.overback_prepare_order(k,'prepare',null)<>'preparing' or public.overback_prepare_order(k,'assign',c)<>'preparing' or public.overback_prepare_order(k,'ready',null)<>'ready_for_dispatch' then raise exception 'paid manual preparation failed';end if;
end$$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$begin if public.overback_dispatch_order('12e40000-0000-4000-8000-000000000001')<>'out_for_delivery' then raise exception 'paid manual dispatch failed';end if;end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"12e30000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"12e30000-0000-4000-8000-000000000021"}',true);
do $$declare k uuid:='12e40000-0000-4000-8000-000000000001';begin
 begin perform public.overback_record_delivery(k,'delivered','104','QA incorrect paid cash');raise exception 'prepaid extra cash accepted';exception when invalid_parameter_value then if sqlerrm<>'collection_mismatch' then raise;end if;end;
 if public.overback_record_delivery(k,'delivered','0','QA prepaid delivered')<>'delivered' then raise exception 'paid manual delivery failed';end if;
end$$;
set constraints all immediate;
reset role;
do $$begin
 if exists(select 1 from overback_private.courier_collections where order_id='12e40000-0000-4000-8000-000000000001') or not exists(select 1 from overback_private.ledger_journals j join overback_private.ledger_lines l on j.id=l.journal_id where j.source_type='order_delivery' and j.source_id='12e40000-0000-4000-8000-000000000001' and l.account_code='2200' and l.debit_yer=13000) then raise exception 'prepaid delivery accounting mismatch';end if;
end$$;
set constraints all deferred;
create temp table qa_return_before on commit drop as select * from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030';
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$begin
 begin perform public.overback_request_customer_return('13000000-0000-4000-8000-000000000001','12e30000-0000-4000-8000-000000000001','QA returned items');raise exception 'missing return policy accepted';exception when invalid_parameter_value then if sqlerrm<>'return_policy_ineligible' then raise;end if;end;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $$declare p uuid;c uuid;begin
 select v.product_id into strict p from public.catalog_variants v where v.id='34050000-0000-4000-8000-000000000030';
 select category_id into strict c from public.catalog_products where id=p;
 perform public.overback_save_return_policy('category',c,true,14,false);
 perform public.overback_save_return_policy('product',p,true,7,false);
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare k uuid:='13000000-0000-4000-8000-000000000001';o uuid:='12e30000-0000-4000-8000-000000000001';begin
 if public.overback_request_customer_return(k,o,'QA returned items')<>k or public.overback_request_customer_return(k,o,'QA returned items')<>k then raise exception 'return request replay';end if;
 begin perform public.overback_request_customer_return(gen_random_uuid(),o,'QA duplicate');raise exception 'duplicate return accepted';exception when invalid_parameter_value then if sqlerrm<>'return_request_conflict' then raise;end if;end;
 begin perform public.overback_inspect_customer_return(k,true,'QA sales inspection');raise exception 'sales inventory accepted';exception when insufficient_privilege then null;end;
 if public.overback_review_customer_return(k,true,'QA approved return')<>'approved' then raise exception 'return review failed';end if;
end$$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$declare k uuid:='13000000-0000-4000-8000-000000000001';begin
 if public.overback_inspect_customer_return(k,true,'QA all items resellable')<>'received' or public.overback_inspect_customer_return(k,true,'QA all items resellable')<>'received' then raise exception 'inspection replay failed';end if;
 begin perform public.overback_refund_customer_return(k,gen_random_uuid(),'QA ref','QA inventory payout');raise exception 'inventory refund accepted';exception when insufficient_privilege then null;end;
end$$;
set constraints all immediate;
reset role;
do $$begin
 if not exists(select 1 from public.inventory_balances b join qa_return_before q using(variant_id) where b.quantity=q.quantity+1 and b.stock_value_yer=q.stock_value_yer+120) then raise exception 'return historical inventory cost mismatch';end if;
 if (select refund_amount from overback_private.customer_returns where id='13000000-0000-4000-8000-000000000001')<>100 then raise exception 'return fee policy mismatch';end if;
end$$;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set constraints all deferred;
set local role authenticated;
do $$declare k uuid:='13000000-0000-4000-8000-000000000001';a uuid:=current_setting('qa.manual_lifecycle_drawer')::uuid;begin
 if public.overback_refund_customer_return(k,a,'QA-RETURN-01','QA actual refund paid')<>'refunded' or public.overback_refund_customer_return(k,a,'QA-RETURN-01','QA actual refund paid')<>'refunded' then raise exception 'refund replay failed';end if;
 if not exists(select 1 from jsonb_array_elements(public.overback_customer_return_queue(0,false)) x where x->>'id'=k::text and x->>'status'='refunded') then raise exception 'return queue mismatch';end if;
end$$;
set constraints all immediate;
reset role;
do $$declare k uuid:='13000000-0000-4000-8000-000000000001';begin
 if (select count(*) from overback_private.ledger_journals where source_id=k)<>2 or (select coalesce(sum(debit_yer-credit_yer),0) from overback_private.ledger_lines where account_code='2210')<>0 then raise exception 'refund journal mismatch';end if;
 if (select sum(stock_value_yer) from public.inventory_balances) is distinct from (select sum(debit_yer-credit_yer) from overback_private.ledger_lines where account_code='1200') then raise exception 'return ledger reconciliation mismatch';end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$begin
 if jsonb_array_length(public.overback_customer_return_queue(0,true))<>0 then raise exception 'manual customer return privacy leak';end if;
 begin perform public.overback_customer_return_queue(0,false);raise exception 'customer staff queue access';exception when insufficient_privilege then null;end;
end$$;
reset role;
\echo 'Paid delivery and return lifecycle complete'
