-- 11C3 candidate: inventory to transit, then exact physical return reversal.
-- No live cutover or revenue recognition. Acquire the shared accounting lock before order/stock locks.
create or replace function overback_private.dispatch_order(p_order uuid)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype; h overback_private.checkout_holds%rowtype;
 assignment_row public.delivery_assignments%rowtype; issue overback_private.order_stock_issues%rowtype;
 bal public.inventory_balances%rowtype; item record; batch record;
 v uuid; cumulative bigint; previous_cost numeric; cumulative_cost numeric; part_cost numeric;
begin
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'dispatch_requires_read_committed' using errcode='25000';end if;
 perform pg_advisory_xact_lock(994116);
 select * into o from public.customer_orders where id=p_order for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 select * into issue from overback_private.order_stock_issues where order_id=o.id;
 if found then
  if o.status='out_for_delivery' and issue.returned_at is null then return o.status;end if;
  raise exception 'order_already_issued' using errcode='22023';
 end if;
 if o.status<>'ready_for_dispatch' then raise exception 'invalid_order_state' using errcode='22023';end if;
 if o.payment_method='manual_transfer' and not exists(select 1 from public.order_transfers t where t.order_id=o.id and t.status='verified') then raise exception 'payment_not_verified' using errcode='22023';end if;
 select * into assignment_row from public.delivery_assignments where order_id=o.id;
 if not found then raise exception 'courier_required' using errcode='22023';end if;
 perform 1 from public.staff_memberships m join auth.users u on u.id=m.user_id where m.user_id=assignment_row.courier_id and m.role='courier' and m.active and u.email_confirmed_at is not null and not u.is_anonymous and (u.banned_until is null or u.banned_until<=now()) for share of m,u;
 if not found then raise exception 'courier_unavailable' using errcode='22023';end if;
 select * into h from overback_private.checkout_holds where id=o.hold_id for update;
 if not found or h.converted_at is null or h.released_at is not null or h.user_id<>o.customer_id then raise exception 'allocation_unavailable' using errcode='22023';end if;
 -- Match the immutable order lines exactly, including unexpected extra allocations.
 if not exists(select 1 from public.customer_order_lines where order_id=o.id) or exists(
  select 1 from (select l.variant_id,sum(a.quantity) as qty from overback_private.checkout_allocations a join public.inventory_lots l on l.id=a.lot_id where a.hold_id=h.id group by l.variant_id) allocated
  full join (select variant_id,quantity from public.customer_order_lines where order_id=o.id) lines on lines.variant_id=allocated.variant_id
  where allocated.qty is distinct from lines.quantity::bigint
 ) then raise exception 'allocation_mismatch' using errcode='22023';end if;
 -- Match existing reservation/receipt/stocktake lock order: all balance rows first, sorted by variant.
 for v in select variant_id from public.customer_order_lines where order_id=o.id order by variant_id loop
  update public.inventory_balances set quantity=quantity where variant_id=v;
  if not found then raise exception 'stock_unavailable' using errcode='22023';end if;
 end loop;
 for batch in select l.id,l.quantity,l.expires_on,a.quantity as allocated from overback_private.checkout_allocations a join public.inventory_lots l on l.id=a.lot_id where a.hold_id=h.id order by l.variant_id,l.id for update of l loop
  if batch.quantity<batch.allocated or batch.quantity<overback_private.held_quantity(batch.id) or batch.expires_on<(clock_timestamp() at time zone 'Asia/Aden')::date then raise exception 'stock_unavailable' using errcode='22023';end if;
 end loop;
 insert into overback_private.order_stock_issues(order_id,courier_id,issued_by) values(o.id,assignment_row.courier_id,auth.uid()) returning * into issue;
 -- Consume just this hold before reducing the lot. Existing lot trigger protects all other holds.
 -- The issue ledger distinguishes a consumed hold from a cancelled hold.
 update overback_private.checkout_holds set released_at=clock_timestamp() where id=h.id;
 for item in select variant_id,quantity from public.customer_order_lines where order_id=o.id order by variant_id loop
  select * into strict bal from public.inventory_balances where variant_id=item.variant_id for update;
  if bal.quantity<item.quantity or bal.quantity<>(select coalesce(sum(quantity),0) from public.inventory_lots where variant_id=item.variant_id) then raise exception 'invalid_stock_balance' using errcode='22023';end if;
  cumulative:=0;previous_cost:=0;
  -- Physical lots were allocated FEFO. Use current moving-average cost, not the acquisition price of a lot.
  -- Cumulative rounding ensures sum of per-lot snapshots equals the per-variant cost exactly.
  for batch in select l.id,a.quantity from overback_private.checkout_allocations a join public.inventory_lots l on l.id=a.lot_id where a.hold_id=h.id and l.variant_id=item.variant_id order by l.expires_on nulls last,l.received_at,l.id loop
   cumulative:=cumulative+batch.quantity;
   cumulative_cost:=case when cumulative=bal.quantity then bal.stock_value_yer else round(cumulative*bal.stock_value_yer/bal.quantity,6) end;
   part_cost:=cumulative_cost-previous_cost;
   insert into overback_private.order_stock_issue_lines(order_id,lot_id,variant_id,quantity,cost_yer) values(o.id,batch.id,item.variant_id,batch.quantity,part_cost);
   update public.inventory_lots set quantity=quantity-batch.quantity where id=batch.id;
   insert into public.inventory_movements(variant_id,lot_id,kind,quantity_delta,value_delta_yer,reason,actor_id,request_id)
    values(item.variant_id,batch.id,'order_issue',-batch.quantity,-part_cost,'تسليم طلب للمندوب',auth.uid(),issue.issue_request_id);
   previous_cost:=cumulative_cost;
  end loop;
  if cumulative<>item.quantity then raise exception 'allocation_mismatch' using errcode='22023';end if;
  update public.inventory_balances set quantity=quantity-item.quantity,stock_value_yer=stock_value_yer-previous_cost,updated_at=clock_timestamp() where variant_id=item.variant_id;
 end loop;
 update public.customer_orders set status='out_for_delivery',updated_at=clock_timestamp() where id=o.id;
 insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(o.id,auth.uid(),o.status,'out_for_delivery','stock_dispatched');
 return 'out_for_delivery';
end $fn$;

create or replace function overback_private.return_dispatched_order(p_order uuid,p_reason text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype; issue overback_private.order_stock_issues%rowtype;
 item record; v uuid; why text:=btrim(p_reason);
begin
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'dispatch_requires_read_committed' using errcode='25000';end if;
 if why is null or char_length(why) not between 3 and 500 then raise exception 'invalid_return_reason' using errcode='22023';end if;
 perform pg_advisory_xact_lock(994116);
 select * into o from public.customer_orders where id=p_order for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 select * into issue from overback_private.order_stock_issues where order_id=o.id for update;
 if not found then raise exception 'issue_unavailable' using errcode='22023';end if;
 if issue.returned_at is not null then
  if o.status='returned_to_warehouse' and issue.return_reason=why then return o.status;end if;
  raise exception 'return_conflict' using errcode='22023';
 end if;
 if o.status<>'delivery_failed' then raise exception 'invalid_order_state' using errcode='22023';end if;
 for v in select distinct variant_id from overback_private.order_stock_issue_lines where order_id=o.id order by 1 loop
  update public.inventory_balances set quantity=quantity where variant_id=v;
  if not found then raise exception 'stock_unavailable' using errcode='22023';end if;
 end loop;
 update overback_private.order_stock_issues set return_request_id=gen_random_uuid(),returned_by=auth.uid(),returned_at=clock_timestamp(),return_reason=why where order_id=o.id returning * into issue;
 for item in select * from overback_private.order_stock_issue_lines where order_id=o.id order by variant_id,lot_id loop
  -- Retain original lot/expiry and restore exactly the historical issued cost.
  update public.inventory_lots set quantity=quantity+item.quantity where id=item.lot_id and variant_id=item.variant_id;
  if not found then raise exception 'lot_unavailable' using errcode='22023';end if;
  update public.inventory_balances set quantity=quantity+item.quantity,stock_value_yer=stock_value_yer+item.cost_yer,updated_at=clock_timestamp() where variant_id=item.variant_id;
  insert into public.inventory_movements(variant_id,lot_id,kind,quantity_delta,value_delta_yer,reason,actor_id,request_id)
   values(item.variant_id,item.lot_id,'order_return',item.quantity,item.cost_yer,why,auth.uid(),issue.return_request_id);
 end loop;
 update public.customer_orders set status='returned_to_warehouse',updated_at=clock_timestamp() where id=o.id;
 insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(o.id,auth.uid(),o.status,'returned_to_warehouse','stock_physically_returned');
 return 'returned_to_warehouse';
end $fn$;

-- Match authoritative issue snapshots to every movement, not merely the sum.
create function overback_private.shipment_accounting_cost(p_order uuid,p_return boolean)
returns numeric language plpgsql stable security invoker set search_path='' as $fn$
declare i overback_private.order_stock_issues%rowtype; req uuid; actor uuid; k text; sign integer; cost numeric;
begin
 select * into strict i from overback_private.order_stock_issues where order_id=p_order;
 req:=case when p_return then i.return_request_id else i.issue_request_id end;
 actor:=case when p_return then i.returned_by else i.issued_by end;
 k:=case when p_return then 'order_return' else 'order_issue' end;
 sign:=case when p_return then 1 else -1 end;
 if req is null or actor is null or not exists(select 1 from overback_private.order_stock_issue_lines where order_id=p_order)
 or exists(
 select 1 from (select lot_id,variant_id,quantity,cost_yer from overback_private.order_stock_issue_lines where order_id=p_order) s
 full join (select lot_id,variant_id,count(*) as n,sum(quantity_delta) as qty,sum(value_delta_yer) as value_yer,bool_and(actor_id=actor and kind=k) as valid from public.inventory_movements where request_id=req group by lot_id,variant_id) m using(lot_id,variant_id)
 where m.n is distinct from 1::bigint or m.valid is distinct from true or m.qty is distinct from sign*s.quantity::bigint or m.value_yer is distinct from sign*s.cost_yer
 ) then raise exception 'shipment_accounting_source_mismatch' using errcode='23514';end if;
 select sum(cost_yer) into cost from overback_private.order_stock_issue_lines where order_id=p_order;
 return cost;
end $fn$;
revoke all on function overback_private.shipment_accounting_cost(uuid,boolean) from public,anon,authenticated;

create function overback_private.post_shipment_accounting()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare i overback_private.order_stock_issues%rowtype; cost numeric; orig overback_private.ledger_journals%rowtype;
begin
 if new.status=old.status or new.status not in ('out_for_delivery','returned_to_warehouse') or not exists(select 1 from overback_private.accounting_cutover) then return new;end if;
 select * into strict i from overback_private.order_stock_issues where order_id=new.id;
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if new.status='out_for_delivery' then
  if old.status<>'ready_for_dispatch' or i.issued_by is distinct from auth.uid() or i.returned_at is not null then raise exception 'shipment_accounting_source_mismatch' using errcode='23514';end if;
  if new.payment_method='manual_transfer' and not exists(select 1 from overback_private.ledger_journals where source_type='verified_transfer' and source_id=new.id and reversal_of is null) then raise exception 'transfer_accounting_required' using errcode='22023';end if;
  cost:=overback_private.shipment_accounting_cost(new.id,false);
  if cost>0 then
   perform overback_private.post_journal('stock_dispatch',new.id,'نقل البضاعة إلى عهدة المندوب',i.issued_by,jsonb_build_array(
    jsonb_build_object('account','1210','debit',cost::text,'credit','0'),jsonb_build_object('account','1200','debit','0','credit',cost::text)));
  end if;
 else
  if old.status<>'delivery_failed' or i.returned_by is distinct from auth.uid() or i.returned_at is null or not exists(select 1 from overback_private.delivery_outcomes where order_id=new.id and outcome='delivery_failed') then raise exception 'shipment_accounting_source_mismatch' using errcode='23514';end if;
  cost:=overback_private.shipment_accounting_cost(new.id,true);
  select * into orig from overback_private.ledger_journals where source_type='stock_dispatch' and source_id=new.id;
  if cost=0 then
   if found then raise exception 'zero_cost_dispatch_mismatch' using errcode='23514';end if;
  else
   if not found or orig.total_yer<>cost or orig.reversal_of is not null then raise exception 'dispatch_accounting_required' using errcode='23514';end if;
   perform overback_private.post_journal('stock_return',new.id,'إعادة البضاعة من عهدة المندوب',i.returned_by,jsonb_build_array(
    jsonb_build_object('account','1210','debit','0','credit',cost::text),jsonb_build_object('account','1200','debit',cost::text,'credit','0')),orig.id);
  end if;
 end if;
 return new;
end $fn$;
revoke all on function overback_private.post_shipment_accounting() from public,anon,authenticated;
create trigger shipment_accounting_on_status after update of status on public.customer_orders for each row execute function overback_private.post_shipment_accounting();

-- Defense in depth: committed shipment journals must match physical issue/return and exact accounts.
create function overback_private.assert_shipment_accounting()
returns trigger language plpgsql set search_path='' as $fn$
declare i overback_private.order_stock_issues%rowtype; cost numeric; is_return boolean;
begin
 if new.source_type not in ('stock_dispatch','stock_return') then return null;end if;
 is_return:=new.source_type='stock_return';
 select * into strict i from overback_private.order_stock_issues where order_id=new.source_id;
 cost:=overback_private.shipment_accounting_cost(new.source_id,is_return);
 if new.total_yer<>cost or new.line_count<>2
 or new.actor_id is distinct from (case when is_return then i.returned_by else i.issued_by end)
 or not exists(select 1 from overback_private.ledger_lines where journal_id=new.id and line_no=1 and account_code='1210' and (case when is_return then credit_yer else debit_yer end)=cost)
 or not exists(select 1 from overback_private.ledger_lines where journal_id=new.id and line_no=2 and account_code='1200' and (case when is_return then debit_yer else credit_yer end)=cost)
 or (is_return and not exists(select 1 from overback_private.ledger_journals j where j.id=new.reversal_of and j.source_type='stock_dispatch' and j.source_id=new.source_id))
 or (not is_return and new.reversal_of is not null) then raise exception 'shipment_journal_mismatch' using errcode='23514';end if;
 return null;
end $fn$;
revoke all on function overback_private.assert_shipment_accounting() from public,anon,authenticated;
create constraint trigger shipment_journal_complete after insert on overback_private.ledger_journals deferrable initially deferred for each row execute function overback_private.assert_shipment_accounting();
