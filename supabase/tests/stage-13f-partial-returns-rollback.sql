-- Mixed inspection of two returned pieces from a three-piece manual COD order.
reset role;
set constraints all deferred;
create temp table qa_partial_stock on commit drop as select * from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030';
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid:='13f00000-0000-4000-8000-000000000001';a uuid:='38000000-0000-4000-8000-000000000001';q jsonb;ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":3}]';begin
 q:=public.overback_manual_order_quote(o,a,'SAR',ls);
 perform public.overback_place_manual_order(o,'phone',a,'QA recipient','777000000','QA delivery address','SAR',ls,q);
 perform public.overback_change_order(o,'confirm');perform public.overback_prepare_order(o,'prepare',null);perform public.overback_prepare_order(o,'assign','12e30000-0000-4000-8000-000000000020');perform public.overback_prepare_order(o,'ready',null);
end$$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$begin perform public.overback_dispatch_order('13f00000-0000-4000-8000-000000000001');end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"12e30000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"12e30000-0000-4000-8000-000000000021"}',true);
do $$begin perform public.overback_record_delivery('13f00000-0000-4000-8000-000000000001','delivered','304','QA partial sale delivered');end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$begin perform public.overback_settle_accounted_collection('13f00000-0000-4000-8000-000000000001',current_setting('qa.manual_lifecycle_drawer')::uuid,'304','QA actual cash received');end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$declare o uuid:='13f00000-0000-4000-8000-000000000001';r uuid:='13f00000-0000-4000-8000-000000000002';ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":2}]';begin
 begin perform public.overback_request_partial_return(r,o,'QA invalid',jsonb_set(ls,'{0,quantity}','4'));raise exception 'excess return accepted';exception when invalid_parameter_value then if sqlerrm<>'return_quantity_exceeded' then raise;end if;end;
 if public.overback_request_partial_return(r,o,'QA two returned',ls) is distinct from r or public.overback_request_partial_return(r,o,'QA two returned',ls) is distinct from r then raise exception 'partial replay';end if;
 begin perform public.overback_request_customer_return(r,o,'QA two returned');raise exception 'full retry alias accepted';exception when invalid_parameter_value then if sqlerrm<>'return_request_conflict' then raise;end if;end;
 if not exists(select 1 from jsonb_array_elements(public.overback_partial_return_details(array[r])) x where x->>'id'=r::text and (x->'lines'->0->>'quantity')::int=2 and jsonb_array_length(x->'lots')=0) then raise exception 'sales details mismatch';end if;
 perform public.overback_review_customer_return(r,true,'QA approved');
end$$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$declare r uuid:='13f00000-0000-4000-8000-000000000002';ls jsonb;details jsonb;begin
 details:=public.overback_partial_return_details(array[r]);ls:=jsonb_build_array(jsonb_build_object('lot_id',details->0->'lots'->0->>'lot_id','quantity',1));
 begin perform public.overback_inspect_customer_return(r,true,'QA legacy');raise exception 'legacy full inspection accepted';exception when invalid_parameter_value then if sqlerrm<>'partial_inspection_required' then raise;end if;end;
 begin perform public.overback_inspect_partial_return(r,jsonb_set(ls,'{0,quantity}','99'),'QA excess');raise exception 'excess restock accepted';exception when invalid_parameter_value then if sqlerrm<>'return_quantity_exceeded' then raise;end if;end;
 if public.overback_inspect_partial_return(r,ls,'QA one resellable one damaged')<>'received' or public.overback_inspect_partial_return(r,ls,'QA one resellable one damaged')<>'received' then raise exception 'partial inspection replay';end if;
end$$;
set constraints all immediate;
reset role;
do $$begin
 if not exists(select 1 from public.inventory_balances b join qa_partial_stock q using(variant_id) where b.quantity=q.quantity-2 and b.stock_value_yer=q.stock_value_yer-240) then raise exception 'partial stock valuation mismatch';end if;
 if not exists(select 1 from overback_private.customer_returns where id='13f00000-0000-4000-8000-000000000002' and refund_amount=200 and refund_yer=25000 and delivery_yer=0) then raise exception 'partial refund amount mismatch';end if;
end$$;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set constraints all deferred;
set local role authenticated;
do $$declare r uuid:='13f00000-0000-4000-8000-000000000002';a uuid:=current_setting('qa.manual_lifecycle_drawer')::uuid;begin
 if public.overback_refund_customer_return(r,a,'QA-13F-PAYOUT','QA actual payout')<>'refunded' or public.overback_refund_customer_return(r,a,'QA-13F-PAYOUT','QA actual payout')<>'refunded' then raise exception 'partial refund replay';end if;
end$$;
set constraints all immediate;
reset role;
do $$begin
 if (select count(*) from overback_private.ledger_journals where source_id='13f00000-0000-4000-8000-000000000002')<>2 or (select coalesce(sum(debit_yer-credit_yer),0) from overback_private.ledger_lines where account_code='2210')<>0 then raise exception 'partial refund journal mismatch';end if;
end$$;
