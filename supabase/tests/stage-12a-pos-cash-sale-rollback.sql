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
 begin perform public.overback_pos_quote(null,'YER','[]');raise exception 'customer POS quote';exception when insufficient_privilege then null;end;
end$$;
reset role;
set constraints all immediate;
