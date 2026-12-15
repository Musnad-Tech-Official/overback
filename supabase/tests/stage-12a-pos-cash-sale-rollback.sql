-- Runs in the clean 11D2 fixture after one online COD order reserved one unit.
reset role;
-- The preceding fixture flushes all deferred checks; restore the normal
-- transaction mode for the new journal and its lines/subledger. Flush again below.
set constraints all deferred;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare id uuid:=gen_random_uuid();r uuid:='34050000-0000-4000-8000-000000000001';a uuid:=current_setting('qa.cutover_sar')::uuid;
 lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":2}]';q jsonb;amt text;begin
 q:=public.overback_pos_quote(r,'SAR',lines);amt:=q->>'total_display';
 if amt::numeric<>200 then raise exception 'POS price mismatch';end if;
 if public.overback_pos_cash_options()->>'enabled'<>'true' then raise exception 'POS cash options disabled';end if;
 begin perform public.overback_pos_quote(r,'SAR','[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":13}]');raise exception 'POS ignored online reservation';exception when invalid_parameter_value then null;end;
 begin perform public.overback_post_pos_sale(id,r,'SAR',lines,q,current_setting('qa.cutover_yer')::uuid,amt);raise exception 'wrong drawer accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_post_pos_sale(id,r,'SAR',lines,q,a,'0');raise exception 'wrong payment accepted';exception when invalid_parameter_value then null;end;
 if public.overback_post_pos_sale(id,r,'SAR',lines,q,a,amt)<>id or public.overback_post_pos_sale(id,r,'SAR',lines,q,a,amt)<>id then raise exception 'POS retry failed';end if;
 begin perform public.overback_post_pos_sale(id,r,'SAR',lines,q,a,'1');raise exception 'conflicting POS retry';exception when invalid_parameter_value then null;end;
 q:=public.overback_pos_receipt(id);
 if q->>'id' is distinct from id::text or (q->>'amount')::numeric is distinct from 200 or q->>'currency' is distinct from 'SAR' or q->>'payment_method' is distinct from 'cash' or jsonb_array_length(q->'lines') is distinct from 1 or (q->'lines'->0->>'quantity')::int is distinct from 2 or (q->'lines'->0->>'unit_display')::numeric is distinct from 100 then raise exception 'POS receipt mismatch';end if;
 if q ?| array['cost_yer','journal_id','cash_account_id','actor_id','quote','yer_per_unit'] or (q->'lines'->0) ?| array['unit_yer','cost_yer'] then raise exception 'POS receipt leaks internals';end if;
 if public.overback_pos_receipt(gen_random_uuid()) is not null or jsonb_array_length(public.overback_pos_receipt_queue(0))<>1 or jsonb_array_length(public.overback_pos_receipt_queue(1))<>0 then raise exception 'POS receipt pagination mismatch';end if;
 begin perform public.overback_pos_receipt_queue(-1);raise exception 'invalid POS page allowed';exception when invalid_parameter_value then null;end;
 perform set_config('qa.pos_sale',id::text,true);
end$$;
reset role;
do $$declare s overback_private.pos_sales%rowtype;b record;begin
 select * into strict s from overback_private.pos_sales where id=current_setting('qa.pos_sale')::uuid;
 if s.revenue_yer<>25000 or s.cost_yer<>240 or (select count(*) from overback_private.pos_sales)<>1 or (select count(*) from overback_private.ledger_journals where source_type='pos_sale')<>1 then raise exception 'POS journal/revenue/cost mismatch';end if;
 if (select quantity from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030')<>11 then raise exception 'POS stock mismatch';end if;
 if (select sum(quantity_delta) from public.inventory_movements where request_id=s.id)<>-2 or (select sum(value_delta_yer) from public.inventory_movements where request_id=s.id)<>-240 then raise exception 'POS movement mismatch';end if;
 if (select sum(stock_value_yer) from public.inventory_balances)<>(select sum(debit_yer-credit_yer) from overback_private.ledger_lines where account_code='1200') then raise exception 'POS inventory control mismatch';end if;
 select * into strict b from overback_private.finance_account_balance(s.cash_account_id);
 if b.original_balance<>200 or b.balance_yer<>25000 then raise exception 'POS drawer balance mismatch';end if;
 if has_table_privilege('authenticated','overback_private.pos_sales','SELECT') or has_function_privilege('anon','public.overback_post_pos_sale(uuid,uuid,text,jsonb,jsonb,uuid,text)','EXECUTE') then raise exception 'POS raw exposure';end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$begin
 begin perform public.overback_pos_cash_options();raise exception 'customer POS access';exception when insufficient_privilege then null;end;
 begin perform public.overback_pos_receipt(current_setting('qa.pos_sale')::uuid);raise exception 'customer POS receipt access';exception when insufficient_privilege then null;end;
 begin perform public.overback_pos_receipt_queue(0);raise exception 'customer POS history access';exception when insufficient_privilege then null;end;
 begin perform public.overback_pos_quote(null,'YER','[]');raise exception 'customer POS quote';exception when insufficient_privilege then null;end;
end$$;
reset role;
set constraints all immediate;

set constraints all deferred;
do $$begin
 begin
  insert into public.inventory_movements(variant_id,lot_id,kind,quantity_delta,value_delta_yer,reason,actor_id,request_id)
  select variant_id,lot_id,'pos_sale',-1,-1,'QA orphan sale',actor_id,gen_random_uuid()
  from public.inventory_movements where request_id=current_setting('qa.pos_sale')::uuid limit 1;
  set constraints public.pos_source_movement_complete immediate;
  raise exception 'orphan POS movement accepted';
 exception when check_violation then if sqlerrm<>'pos_sale_source_incomplete' then raise;end if;end;
 if has_function_privilege('anon','public.overback_pos_receipt(uuid)','EXECUTE') or has_function_privilege('anon','public.overback_pos_receipt_queue(integer)','EXECUTE') then raise exception 'anonymous POS receipt exposure';end if;
end$$;
set constraints all immediate;
