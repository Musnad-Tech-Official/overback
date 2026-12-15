-- Mixed inspection of two returned pieces from a three-piece online COD order.
reset role;
set constraints all deferred;
create temp table qa_partial_stock on commit drop as select * from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030';
create temp table qa_partial_online(id uuid);
grant select,insert on qa_partial_online to authenticated;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare o uuid;a uuid;q jsonb;h uuid;ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":3}]';begin
 select id into strict a from public.customer_addresses where active;
 q:=public.overback_checkout_quote(a,'SAR',ls);
 h:=(public.overback_reserve_checkout(gen_random_uuid(),a,'SAR',ls,q)->>'hold_id')::uuid;
 o:=public.overback_place_cod_order(h);insert into qa_partial_online values(o);
 if jsonb_array_length(public.overback_my_partial_return_options(o))<>0 then raise exception 'undelivered partial options';end if;
end$$;
reset role;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid:=(select id from qa_partial_online);begin
 perform public.overback_change_order(o,'confirm');perform public.overback_prepare_order(o,'prepare',null);perform public.overback_prepare_order(o,'assign','12e30000-0000-4000-8000-000000000020');perform public.overback_prepare_order(o,'ready',null);
end$$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$begin perform public.overback_dispatch_order((select id from qa_partial_online));end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"12e30000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"12e30000-0000-4000-8000-000000000021"}',true);
do $$begin perform public.overback_record_delivery((select id from qa_partial_online),'delivered','304','QA partial sale delivered');end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$begin perform public.overback_settle_accounted_collection((select id from qa_partial_online),current_setting('qa.manual_lifecycle_drawer')::uuid,'304','QA actual cash received');end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"13b00000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"13b00000-0000-4000-8000-000000000021"}',true);
do $$declare o uuid:=(select id from qa_partial_online);begin
 if jsonb_array_length(public.overback_my_partial_return_options(o))<>0 then raise exception 'foreign partial options exposed';end if;
 begin perform public.overback_request_my_partial_return(o,'QA foreign','[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":2}]');raise exception 'foreign partial accepted';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare o uuid:=(select id from qa_partial_online);r uuid;ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":2}]';s jsonb;begin
 s:=public.overback_my_partial_return_options(o);
 if jsonb_array_length(s)<>1 or (s->0->>'quantity')::int<>3 or (s->0->>'unit_display')::numeric<>100 then raise exception 'own partial options mismatch';end if;
 begin perform public.overback_request_my_partial_return(o,'QA invalid',jsonb_set(ls,'{0,quantity}','4'));raise exception 'excess return accepted';exception when invalid_parameter_value then if sqlerrm<>'return_quantity_exceeded' then raise;end if;end;
 r:=public.overback_request_my_partial_return(o,'QA two returned',ls);
 if public.overback_request_my_partial_return(o,'QA two returned',ls) is distinct from r then raise exception 'partial replay';end if;
 begin perform public.overback_request_my_partial_return(o,'QA two returned',jsonb_set(ls,'{0,quantity}','1'));raise exception 'changed quantity accepted';exception when invalid_parameter_value then if sqlerrm<>'return_request_conflict' then raise;end if;end;
 begin perform public.overback_request_my_return(o,'QA two returned');raise exception 'full retry alias accepted';exception when invalid_parameter_value then if sqlerrm<>'return_request_conflict' then raise;end if;end;
 if jsonb_array_length(public.overback_my_partial_return_options(o))<>0 or not exists(select 1 from jsonb_array_elements(public.overback_my_return_summaries(array[o])) z where z->>'return_id'=r::text and (z->>'refund_amount')::numeric=200) then raise exception 'own partial summary mismatch';end if;
 perform set_config('qa.partial_return_id',r::text,true);
end$$;
reset role;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare r uuid:=current_setting('qa.partial_return_id')::uuid;begin
 if not exists(select 1 from jsonb_array_elements(public.overback_partial_return_details(array[r])) x where x->>'id'=r::text and (x->'lines'->0->>'quantity')::int=2 and jsonb_array_length(x->'lots')=0) then raise exception 'sales details mismatch';end if;
 perform public.overback_review_customer_return(r,true,'QA approved');
end$$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$declare r uuid:=current_setting('qa.partial_return_id')::uuid;ls jsonb;details jsonb;begin
 details:=public.overback_partial_return_details(array[r]);ls:=jsonb_build_array(jsonb_build_object('lot_id',details->0->'lots'->0->>'lot_id','quantity',1));
 begin perform public.overback_inspect_customer_return(r,true,'QA legacy');raise exception 'legacy full inspection accepted';exception when invalid_parameter_value then if sqlerrm<>'partial_inspection_required' then raise;end if;end;
 begin perform public.overback_inspect_partial_return(r,jsonb_set(ls,'{0,quantity}','99'),'QA excess');raise exception 'excess restock accepted';exception when invalid_parameter_value then if sqlerrm<>'return_quantity_exceeded' then raise;end if;end;
 if public.overback_inspect_partial_return(r,ls,'QA one resellable one damaged')<>'received' or public.overback_inspect_partial_return(r,ls,'QA one resellable one damaged')<>'received' then raise exception 'partial inspection replay';end if;
end$$;
set constraints all immediate;
reset role;
do $$begin
 if not exists(select 1 from public.inventory_balances b join qa_partial_stock q using(variant_id) where b.quantity=q.quantity-2 and b.stock_value_yer=q.stock_value_yer-240) then raise exception 'partial stock valuation mismatch';end if;
 if not exists(select 1 from overback_private.customer_returns where id=current_setting('qa.partial_return_id')::uuid and refund_amount=200 and refund_yer=25000 and delivery_yer=0) then raise exception 'partial refund amount mismatch';end if;
end$$;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set constraints all deferred;
set local role authenticated;
do $$declare r uuid:=current_setting('qa.partial_return_id')::uuid;a uuid:=current_setting('qa.manual_lifecycle_drawer')::uuid;begin
 if public.overback_refund_customer_return(r,a,'QA-13F-PAYOUT','QA actual payout')<>'refunded' or public.overback_refund_customer_return(r,a,'QA-13F-PAYOUT','QA actual payout')<>'refunded' then raise exception 'partial refund replay';end if;
end$$;
set constraints all immediate;
reset role;
do $$begin
 if (select count(*) from overback_private.ledger_journals where source_id=current_setting('qa.partial_return_id')::uuid)<>2 or (select coalesce(sum(debit_yer-credit_yer),0) from overback_private.ledger_lines where account_code='2210')<>0 then raise exception 'partial refund journal mismatch';end if;
end$$;
