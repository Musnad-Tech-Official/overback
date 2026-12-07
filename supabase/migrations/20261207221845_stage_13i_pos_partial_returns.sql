-- One immutable return per receipt, supports partial and mixed-condition inspection.
alter table overback_private.pos_returns add column selection jsonb,add column restock_lots jsonb,add column partial_amount numeric(26,2),add column partial_yer numeric(26,6),
 add constraint pos_return_selection_check check((selection is null and restock_lots is null and partial_amount is null and partial_yer is null) or (selection is not null and restock_lots is not null and partial_amount is not null and partial_amount>0 and partial_yer is not null and partial_yer>0));
create or replace function overback_private.receive_pos_return(p_sale uuid,p_restock boolean,p_note text)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare s overback_private.pos_sales%rowtype;r overback_private.pos_returns%rowtype;
 k uuid:=gen_random_uuid();why text:=btrim(p_note);v uuid;item record;cost numeric:=0;lines jsonb;jid uuid;
begin
 if not overback_private.pos_return_manager() then raise exception 'pos_return_denied' using errcode='42501';end if;
 if p_sale is null or p_restock is null or why is null or char_length(why) not between 3 and 500 then raise exception 'invalid_pos_return' using errcode='22023';end if;
 perform overback_private.require_commercial_accounting();
 select * into s from overback_private.pos_sales where id=p_sale for update;
 if not found then raise exception 'return_unavailable' using errcode='22023';end if;
 select * into r from overback_private.pos_returns where sale_id=s.id;
 if found then
  if r.selection is not null or r.restock is distinct from p_restock or r.note is distinct from why then raise exception 'return_inspection_conflict' using errcode='22023';end if;
  return r.id;
 end if;
 if not exists(select 1 from overback_private.ledger_journals j where j.id=s.journal_id and j.source_type='pos_sale' and j.source_id=s.id and j.reversal_of is null and not exists(select 1 from overback_private.ledger_journals z where z.reversal_of=j.id)) then raise exception 'return_accounting_missing' using errcode='23514';end if;
 if jsonb_array_length(s.quote->'lines')=0 or exists(
 select 1 from jsonb_array_elements(s.quote->'lines') x
 left join public.catalog_variants cv on cv.id=(x.value->>'variant_id')::uuid
 left join public.catalog_products cp on cp.id=cv.product_id
 left join lateral(select rp.* from overback_private.return_policies rp where rp.product_id=cp.id or rp.category_id=cp.category_id order by (rp.product_id is not null) desc limit 1) p on true
 where p.allowed is distinct from true or clock_timestamp()>s.created_at+make_interval(days=>p.days)
 ) then raise exception 'return_policy_ineligible' using errcode='22023';end if;
 if not exists(select 1 from overback_private.pos_sale_lots where sale_id=s.id)
 or exists(select 1 from (select variant_id,sum(quantity) qty from overback_private.pos_sale_lots where sale_id=s.id group by variant_id) a full join (select (x.value->>'variant_id')::uuid variant_id,(x.value->>'quantity')::bigint qty from jsonb_array_elements(s.quote->'lines') x) b using(variant_id) where a.qty is distinct from b.qty)
 or (select sum(cost_yer) from overback_private.pos_sale_lots where sale_id=s.id) is distinct from s.cost_yer then raise exception 'return_stock_issue_missing' using errcode='23514';end if;
 if p_restock then
  for v in select distinct variant_id from overback_private.pos_sale_lots where sale_id=s.id order by 1 loop
   update public.inventory_balances set quantity=quantity where variant_id=v;if not found then raise exception 'stock_unavailable' using errcode='22023';end if;
  end loop;
  for item in select p.*,l.expires_on from overback_private.pos_sale_lots p join public.inventory_lots l on l.id=p.lot_id where p.sale_id=s.id order by p.variant_id,p.lot_id loop
   if item.expires_on is not null and item.expires_on<(clock_timestamp() at time zone 'Asia/Aden')::date then raise exception 'return_expired_stock' using errcode='22023';end if;
   update public.inventory_lots set quantity=quantity+item.quantity where id=item.lot_id and variant_id=item.variant_id;
   if not found then raise exception 'lot_unavailable' using errcode='22023';end if;
   update public.inventory_balances set quantity=quantity+item.quantity,stock_value_yer=stock_value_yer+item.cost_yer,updated_at=clock_timestamp() where variant_id=item.variant_id;
   insert into public.inventory_movements(variant_id,lot_id,kind,quantity_delta,value_delta_yer,reason,actor_id,request_id)
   values(item.variant_id,item.lot_id,'customer_return',item.quantity,item.cost_yer,why,auth.uid(),k);
   cost:=cost+item.cost_yer;
  end loop;
 end if;
 lines:=jsonb_build_array(jsonb_build_object('account','4100','debit',s.revenue_yer,'credit',0),jsonb_build_object('account','2210','debit',0,'credit',s.revenue_yer));
 if cost>0 then lines:=lines||jsonb_build_array(jsonb_build_object('account','1200','debit',cost,'credit',0),jsonb_build_object('account','5100','debit',0,'credit',cost));end if;
 jid:=overback_private.post_journal('pos_return',k,'استلام مرتجع بيع نقدي',auth.uid(),lines);
 insert into overback_private.pos_returns(id,sale_id,actor_id,note,restock,cost_restored_yer,journal_id) values(k,s.id,auth.uid(),why,p_restock,cost,jid);
 return k;
end $fn$;
create or replace function overback_private.pay_pos_return(p_sale uuid,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare s overback_private.pos_sales%rowtype;r overback_private.pos_returns%rowtype;p overback_private.pos_return_payouts%rowtype;
 a overback_private.finance_subaccounts%rowtype;original overback_private.finance_subledger_lines%rowtype;bal record;refund_amount numeric;refund_yer numeric;why text:=btrim(p_note);jid uuid;
begin
 if not overback_private.pos_return_manager() then raise exception 'pos_return_denied' using errcode='42501';end if;
 if p_sale is null or why is null or char_length(why) not between 3 and 500 then raise exception 'invalid_pos_return' using errcode='22023';end if;
 perform overback_private.require_commercial_accounting();
 select * into s from overback_private.pos_sales where id=p_sale for update;
 if not found then raise exception 'return_unavailable' using errcode='22023';end if;
 select * into r from overback_private.pos_returns where sale_id=s.id;
 if not found then raise exception 'return_not_received' using errcode='22023';end if;
 select * into p from overback_private.pos_return_payouts where return_id=r.id;
 if found then
  if p.note is distinct from why then raise exception 'return_refund_conflict' using errcode='22023';end if;
  return 'refunded';
 end if;
 select * into original from overback_private.finance_subledger_lines where journal_id=s.journal_id and line_no=1;
 if not found or original.subaccount_id is distinct from s.cash_account_id or original.currency_code is distinct from s.currency_code or original.original_amount is distinct from s.amount or original.amount_yer is distinct from s.revenue_yer then raise exception 'return_accounting_missing' using errcode='23514';end if;
 select * into a from overback_private.finance_subaccounts where id=s.cash_account_id;
 if not found or a.kind<>'cash' or a.currency_code<>s.currency_code or overback_private.finance_account_state(a.id)<>'active' then raise exception 'return_account_unavailable' using errcode='22023';end if;
 select * into strict bal from overback_private.finance_account_balance(a.id);
 refund_amount:=coalesce(r.partial_amount,s.amount);refund_yer:=coalesce(r.partial_yer,s.revenue_yer);
 if refund_amount>s.amount or refund_yer>s.revenue_yer or round(refund_amount*original.yer_per_unit,6)<>refund_yer then raise exception 'return_accounting_missing' using errcode='23514';end if;
 if bal.original_balance<refund_amount or bal.balance_yer<refund_yer then raise exception 'return_insufficient_account_balance' using errcode='22023';end if;
 jid:=overback_private.post_journal('pos_refund',r.id,'رد نقدي من الصندوق الأصلي',auth.uid(),jsonb_build_array(jsonb_build_object('account','2210','debit',refund_yer,'credit',0),jsonb_build_object('account',a.control_code,'debit',0,'credit',refund_yer)));
 insert into overback_private.finance_subledger_lines(journal_id,line_no,subaccount_id,currency_code,original_amount,rate_id,yer_per_unit,amount_yer)
 values(jid,2,a.id,s.currency_code,refund_amount,original.rate_id,original.yer_per_unit,refund_yer);
 insert into overback_private.pos_return_payouts(return_id,actor_id,note,journal_id) values(r.id,auth.uid(),why,jid);
 return 'refunded';
end $fn$;
create or replace function overback_private.pos_return_status(p_sale uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.order_manager() then raise exception 'pos_return_denied' using errcode='42501';end if;
 return (select jsonb_build_object('sale_id',s.id,'return_id',r.id,'status',case when p.return_id is not null then 'refunded' when r.id is not null then 'received' else 'none' end,'amount',coalesce(r.partial_amount,s.amount)::text,'currency',s.currency_code,'restock',r.restock,'cash_label',case when overback_private.pos_return_manager() then a.label end)
 from overback_private.pos_sales s join overback_private.finance_subaccounts a on a.id=s.cash_account_id
 left join overback_private.pos_returns r on r.sale_id=s.id left join overback_private.pos_return_payouts p on p.return_id=r.id where s.id=p_sale);
end $fn$;

create function overback_private.receive_pos_partial_return(p_sale uuid,p_lines jsonb,p_lots jsonb,p_note text)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare s overback_private.pos_sales%rowtype;r overback_private.pos_returns%rowtype;
 k uuid:=gen_random_uuid();why text:=btrim(p_note);v uuid;item record;cost numeric:=0;part numeric;lines jsonb;jid uuid;
 selected jsonb;restocked jsonb;entry jsonb;seen uuid[]:='{}';key uuid;qty integer;amount numeric:=0;value_yer numeric;rate numeric;
begin
 if not overback_private.pos_return_manager() then raise exception 'pos_return_denied' using errcode='42501';end if;
 if p_sale is null or why is null or char_length(why) not between 3 and 500 or jsonb_typeof(p_lines) is distinct from 'array' or jsonb_typeof(p_lots) is distinct from 'array' then raise exception 'invalid_pos_return' using errcode='22023';end if;
 if jsonb_array_length(p_lines) not between 1 and 30 or jsonb_array_length(p_lots)>100 or octet_length(p_lines::text)>10000 or octet_length(p_lots::text)>15000 then raise exception 'invalid_pos_return' using errcode='22023';end if;
 for entry in select value from jsonb_array_elements(p_lines) loop
  if jsonb_typeof(entry) is distinct from 'object' or not(entry ?& array['variant_id','quantity']) or (select count(*) from jsonb_object_keys(entry))<>2 or coalesce(entry->>'quantity','') !~ '^[1-9][0-9]?$' then raise exception 'invalid_pos_return' using errcode='22023';end if;
  key:=(entry->>'variant_id')::uuid;if key is null or key=any(seen) then raise exception 'invalid_pos_return' using errcode='22023';end if;seen:=array_append(seen,key);
 end loop;
 seen:='{}';
 for entry in select value from jsonb_array_elements(p_lots) loop
  if jsonb_typeof(entry) is distinct from 'object' or not(entry ?& array['lot_id','quantity']) or (select count(*) from jsonb_object_keys(entry))<>2 or coalesce(entry->>'quantity','') !~ '^[1-9][0-9]?$' then raise exception 'invalid_pos_return' using errcode='22023';end if;
  key:=(entry->>'lot_id')::uuid;if key is null or key=any(seen) then raise exception 'invalid_pos_return' using errcode='22023';end if;seen:=array_append(seen,key);
 end loop;
 select jsonb_agg(jsonb_build_object('variant_id',(x.value->>'variant_id')::uuid,'quantity',(x.value->>'quantity')::int) order by (x.value->>'variant_id')::uuid) into selected from jsonb_array_elements(p_lines) x;
 select coalesce(jsonb_agg(jsonb_build_object('lot_id',(x.value->>'lot_id')::uuid,'quantity',(x.value->>'quantity')::int) order by (x.value->>'lot_id')::uuid),'[]'::jsonb) into restocked from jsonb_array_elements(p_lots) x;
 perform overback_private.require_commercial_accounting();
 select * into s from overback_private.pos_sales where id=p_sale for update;
 if not found then raise exception 'return_unavailable' using errcode='22023';end if;
 select * into r from overback_private.pos_returns where sale_id=s.id;
 if found then
  if r.selection is distinct from selected or r.restock_lots is distinct from restocked or r.note is distinct from why then raise exception 'return_inspection_conflict' using errcode='22023';end if;return r.id;
 end if;
 if not exists(select 1 from overback_private.ledger_journals j where j.id=s.journal_id and j.source_type='pos_sale' and j.source_id=s.id and j.reversal_of is null and not exists(select 1 from overback_private.ledger_journals z where z.reversal_of=j.id)) then raise exception 'return_accounting_missing' using errcode='23514';end if;
 if not exists(select 1 from overback_private.pos_sale_lots where sale_id=s.id) or exists(select 1 from (select variant_id,sum(quantity) qty from overback_private.pos_sale_lots where sale_id=s.id group by variant_id) a full join (select (x.value->>'variant_id')::uuid variant_id,(x.value->>'quantity')::bigint qty from jsonb_array_elements(s.quote->'lines') x) b using(variant_id) where a.qty is distinct from b.qty) or (select sum(cost_yer) from overback_private.pos_sale_lots where sale_id=s.id) is distinct from s.cost_yer then raise exception 'return_stock_issue_missing' using errcode='23514';end if;
 for entry in select value from jsonb_array_elements(selected) loop
  key:=(entry->>'variant_id')::uuid;qty:=(entry->>'quantity')::int;
  select x.value,p.allowed,p.days into item from jsonb_array_elements(s.quote->'lines') x
  join public.catalog_variants cv on cv.id=(x.value->>'variant_id')::uuid join public.catalog_products cp on cp.id=cv.product_id
  left join lateral(select rp.* from overback_private.return_policies rp where rp.product_id=cp.id or rp.category_id=cp.category_id order by (rp.product_id is not null) desc limit 1) p on true where cv.id=key;
  if not found or qty>(item.value->>'quantity')::int then raise exception 'return_quantity_exceeded' using errcode='22023';end if;
  if item.allowed is distinct from true or clock_timestamp()>s.created_at+make_interval(days=>item.days) then raise exception 'return_policy_ineligible' using errcode='22023';end if;
  amount:=amount+qty*(item.value->>'unit_display')::numeric;
 end loop;
 rate:=(s.quote->>'yer_per_unit')::numeric;value_yer:=round(amount*rate,6);
 if amount<=0 or amount>s.amount or value_yer<=0 or value_yer>s.revenue_yer then raise exception 'return_quantity_exceeded' using errcode='22023';end if;
 for entry in select value from jsonb_array_elements(restocked) loop
  key:=(entry->>'lot_id')::uuid;qty:=(entry->>'quantity')::int;
  select p.*,l.expires_on into item from overback_private.pos_sale_lots p join public.inventory_lots l on l.id=p.lot_id where p.sale_id=s.id and p.lot_id=key;
  if not found or qty>item.quantity or not exists(select 1 from jsonb_array_elements(selected) x where (x.value->>'variant_id')::uuid=item.variant_id) then raise exception 'return_quantity_exceeded' using errcode='22023';end if;
  if item.expires_on is not null and item.expires_on<(clock_timestamp() at time zone 'Asia/Aden')::date then raise exception 'return_expired_stock' using errcode='22023';end if;
 end loop;
 if exists(select 1 from jsonb_array_elements(selected) a where (a.value->>'quantity')::int<(select coalesce(sum((b.value->>'quantity')::int),0) from jsonb_array_elements(restocked) b join overback_private.pos_sale_lots p on p.sale_id=s.id and p.lot_id=(b.value->>'lot_id')::uuid where p.variant_id=(a.value->>'variant_id')::uuid)) then raise exception 'return_quantity_exceeded' using errcode='22023';end if;
 for v in select distinct p.variant_id from jsonb_array_elements(restocked) x join overback_private.pos_sale_lots p on p.sale_id=s.id and p.lot_id=(x.value->>'lot_id')::uuid order by 1 loop
  update public.inventory_balances set quantity=quantity where variant_id=v;if not found then raise exception 'stock_unavailable' using errcode='22023';end if;
 end loop;
 for item in select p.*,(x.value->>'quantity')::int restore_qty from jsonb_array_elements(restocked) x join overback_private.pos_sale_lots p on p.sale_id=s.id and p.lot_id=(x.value->>'lot_id')::uuid order by p.variant_id,p.lot_id loop
  part:=round(item.cost_yer*item.restore_qty/item.quantity,6);
  update public.inventory_lots set quantity=quantity+item.restore_qty where id=item.lot_id and variant_id=item.variant_id;if not found then raise exception 'lot_unavailable' using errcode='22023';end if;
  update public.inventory_balances set quantity=quantity+item.restore_qty,stock_value_yer=stock_value_yer+part,updated_at=clock_timestamp() where variant_id=item.variant_id;
  insert into public.inventory_movements(variant_id,lot_id,kind,quantity_delta,value_delta_yer,reason,actor_id,request_id) values(item.variant_id,item.lot_id,'customer_return',item.restore_qty,part,why,auth.uid(),k);cost:=cost+part;
 end loop;
 lines:=jsonb_build_array(jsonb_build_object('account','4100','debit',value_yer,'credit',0),jsonb_build_object('account','2210','debit',0,'credit',value_yer));
 if cost>0 then lines:=lines||jsonb_build_array(jsonb_build_object('account','1200','debit',cost,'credit',0),jsonb_build_object('account','5100','debit',0,'credit',cost));end if;
 jid:=overback_private.post_journal('pos_return',k,'استلام مرتجع بيع نقدي محدد الكميات',auth.uid(),lines);
 insert into overback_private.pos_returns(id,sale_id,actor_id,note,restock,cost_restored_yer,journal_id,selection,restock_lots,partial_amount,partial_yer) values(k,s.id,auth.uid(),why,jsonb_array_length(restocked)>0,cost,jid,selected,restocked,amount,value_yer);
 return k;
end $fn$;
create function overback_private.pos_return_lots(p_sale uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.pos_return_manager() then raise exception 'pos_return_denied' using errcode='42501';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('lot_id',p.lot_id,'variant_id',p.variant_id,'lot_code',l.lot_code,'quantity',p.quantity,'expired',l.expires_on is not null and l.expires_on<(statement_timestamp() at time zone 'Asia/Aden')::date) order by p.variant_id,p.lot_id) from (select * from overback_private.pos_sale_lots where sale_id=p_sale order by variant_id,lot_id limit 101) p join public.inventory_lots l on l.id=p.lot_id),'[]'::jsonb);
end $fn$;
revoke all on function overback_private.receive_pos_partial_return(uuid,jsonb,jsonb,text) from public,anon,authenticated;
grant execute on function overback_private.receive_pos_partial_return(uuid,jsonb,jsonb,text) to authenticated;
create function public.overback_receive_pos_partial_return(p_sale uuid,p_lines jsonb,p_lots jsonb,p_note text) returns uuid language sql volatile security invoker set search_path='' as $fn$ select overback_private.receive_pos_partial_return(p_sale,p_lines,p_lots,p_note) $fn$;
revoke all on function public.overback_receive_pos_partial_return(uuid,jsonb,jsonb,text) from public,anon,authenticated;
grant execute on function public.overback_receive_pos_partial_return(uuid,jsonb,jsonb,text) to authenticated;
revoke all on function overback_private.pos_return_lots(uuid) from public,anon,authenticated;
grant execute on function overback_private.pos_return_lots(uuid) to authenticated;
create function public.overback_pos_return_lots(p_sale uuid) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.pos_return_lots(p_sale) $fn$;
revoke all on function public.overback_pos_return_lots(uuid) from public,anon,authenticated;
grant execute on function public.overback_pos_return_lots(uuid) to authenticated;
