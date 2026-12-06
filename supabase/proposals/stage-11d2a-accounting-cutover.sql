-- 11D2A: commercial guard and internally qualified, owner-only cutover.
-- No public activation RPC. All gates fail closed until a real cutover row exists.
create function overback_private.require_commercial_accounting()
returns void language plpgsql volatile security invoker set search_path='' as $fn$
begin
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'accounting_requires_read_committed' using errcode='25000';end if;
 perform pg_advisory_xact_lock(994116);
 if not exists(select 1 from overback_private.accounting_cutover) then raise exception 'accounting_not_enabled' using errcode='22023';end if;
end $fn$;
revoke all on function overback_private.require_commercial_accounting() from public,anon,authenticated;

create or replace function overback_private.reserve_checkout(p_request_id uuid,p_address uuid,p_currency text,p_lines jsonb,p_expected_quote jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); prior overback_private.checkout_holds%rowtype;
 fresh jsonb; h uuid; until_at timestamptz; v uuid; item jsonb; batch record; remaining integer; take_qty integer;
begin
 if not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'checkout_requires_read_committed' using errcode='25000';end if;
 if p_request_id is null or jsonb_typeof(p_lines) is distinct from 'array'
 or jsonb_typeof(p_expected_quote) is distinct from 'object' then raise exception 'invalid_hold' using errcode='22023';end if;
 if jsonb_array_length(p_lines) not between 1 and 30 or octet_length(p_lines::text)>10000
 or octet_length(p_expected_quote::text)>20000 then raise exception 'invalid_hold' using errcode='22023';end if;
 perform overback_private.require_commercial_accounting();
 perform pg_advisory_xact_lock(hashtextextended(actor::text,847201));
 select * into prior from overback_private.checkout_holds where user_id=actor and request_id=p_request_id;
 if found then
  if prior.request_lines<>p_lines or prior.quote<>p_expected_quote
   or prior.quote->>'address_id' is distinct from p_address::text
   or prior.quote->>'currency' is distinct from p_currency then raise exception 'hold_request_conflict' using errcode='22023';end if;
  return jsonb_build_object('hold_id',prior.id,'expires_at',prior.expires_at,'quote',prior.quote,
   'active',prior.released_at is null and prior.converted_at is null and prior.expires_at>clock_timestamp());
 end if;
 if exists(select 1 from overback_private.checkout_holds where user_id=actor and released_at is null and converted_at is null and expires_at>clock_timestamp())
 then raise exception 'active_hold_exists' using errcode='22023';end if;
 -- Lock balance rows before checking current availability. Inventory writes follow the same order.
 for v in select distinct (value->>'variant_id')::uuid from jsonb_array_elements(p_lines) order by 1 loop
  -- Touch the balance version as well as acquiring its lock: concurrent higher-isolation
  -- stock writers must not proceed on a snapshot predating a committed hold.
  update public.inventory_balances set quantity=quantity where variant_id=v;
  if not found then raise exception 'insufficient_stock' using errcode='22023';end if;
 end loop;
 if (statement_timestamp() at time zone 'Asia/Aden')::date<>(clock_timestamp() at time zone 'Asia/Aden')::date then raise exception 'retry_hold' using errcode='22023';end if;
 fresh:=overback_private.checkout_quote(p_address,p_currency,p_lines);
 if fresh is distinct from p_expected_quote then raise exception 'quote_changed' using errcode='22023';end if;
 until_at:=least(clock_timestamp()+interval '15 minutes',((clock_timestamp() at time zone 'Asia/Aden')::date+1)::timestamp at time zone 'Asia/Aden');
 if until_at<=clock_timestamp() then raise exception 'retry_hold' using errcode='22023';end if;
 insert into overback_private.checkout_holds(user_id,request_id,quote,request_lines,expires_at)
 values(actor,p_request_id,fresh,p_lines,until_at) returning id into h;
 for item in select value from jsonb_array_elements(fresh->'lines') loop
  v:=(item->>'variant_id')::uuid;remaining:=(item->>'quantity')::integer;
  for batch in select l.id,l.quantity-overback_private.held_quantity(l.id) as free_qty
   from public.inventory_lots l where l.variant_id=v and l.quantity>0
   and (l.expires_on is null or l.expires_on >= (statement_timestamp() at time zone 'Asia/Aden')::date)
   order by l.expires_on asc nulls last,l.received_at,l.id for update of l
  loop
   take_qty:=least(remaining,greatest(batch.free_qty,0))::integer;
   if take_qty>0 then
    insert into overback_private.checkout_allocations(hold_id,lot_id,quantity) values(h,batch.id,take_qty);
    remaining:=remaining-take_qty;
   end if;
   exit when remaining=0;
  end loop;
  if remaining<>0 then raise exception 'insufficient_stock' using errcode='22023';end if;
 end loop;
 if until_at<=clock_timestamp() then raise exception 'retry_hold' using errcode='22023';end if;
 return jsonb_build_object('hold_id',h,'expires_at',until_at,'quote',fresh,'active',true);
end $fn$;

create or replace function overback_private.place_order(p_hold uuid,p_destination uuid)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); h overback_private.checkout_holds%rowtype; existing uuid; order_key uuid;
 addr jsonb; item jsonb; v uuid; product record; destination public.payment_destinations%rowtype; method text;
begin
 if not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'checkout_requires_read_committed' using errcode='25000';end if;
 perform overback_private.require_commercial_accounting();
 perform pg_advisory_xact_lock(994115);
 perform pg_advisory_xact_lock(hashtextextended(actor::text,847201));
 select id into existing from public.customer_orders where hold_id=p_hold and customer_id=actor;
 if found then
  if not exists(select 1 from public.customer_orders o left join public.order_transfers t on t.order_id=o.id where o.id=existing and ((p_destination is null and o.payment_method='cash_on_delivery') or (p_destination is not null and o.payment_method='manual_transfer' and t.destination_id=p_destination))) then raise exception 'order_payment_conflict' using errcode='22023';end if;
  return existing;
 end if;
 select * into h from overback_private.checkout_holds where id=p_hold and user_id=actor for update;
 if not found or h.released_at is not null or h.converted_at is not null or h.expires_at<=clock_timestamp() then raise exception 'hold_unavailable' using errcode='22023';end if;
 method:=case when p_destination is null then 'cash_on_delivery' else 'manual_transfer' end;
 if p_destination is not null then
  if exists(select 1 from public.customer_orders o join public.order_transfers t on t.order_id=o.id where o.customer_id=actor and o.status='pending_confirmation' and t.status in ('awaiting_proof','submitted')) then raise exception 'pending_transfer_exists' using errcode='22023';end if;
  select * into destination from public.payment_destinations d where d.id=p_destination and d.active and exists(select 1 from public.currencies c where c.code=d.currency_code and c.enabled) and d.currency_code=h.quote->>'currency' and (d.region_id is null or d.region_id=(h.quote->>'region_id')::uuid) for share;
  if not found then raise exception 'payment_destination_unavailable' using errcode='22023';end if;
  if not exists(select 1 from overback_private.finance_destination_links l join overback_private.finance_subaccounts s on s.id=l.subaccount_id where l.destination_id=destination.id and s.kind=destination.kind and s.currency_code=destination.currency_code and overback_private.finance_account_state(s.id)='active') then raise exception 'payment_destination_account_unavailable' using errcode='22023';end if;
 elsif not exists(select 1 from overback_private.finance_subaccounts s where s.kind='cash' and s.currency_code=h.quote->>'currency' and overback_private.finance_account_state(s.id)='active') then raise exception 'collection_cash_account_unavailable' using errcode='22023';
 end if;
 -- Lock all stock variants using the same order as receipts, damage and reservation.
 for v in select distinct l.variant_id from overback_private.checkout_allocations a join public.inventory_lots l on l.id=a.lot_id where a.hold_id=h.id order by 1 loop
  update public.inventory_balances set quantity=quantity where variant_id=v;
  if not found then raise exception 'stock_unavailable' using errcode='22023';end if;
 end loop;
 if h.expires_at<=clock_timestamp() then raise exception 'hold_unavailable' using errcode='22023';end if;
 if exists(select 1 from overback_private.checkout_allocations a join public.inventory_lots l on l.id=a.lot_id where a.hold_id=h.id and (l.quantity<overback_private.held_quantity(l.id) or l.expires_on<(clock_timestamp() at time zone 'Asia/Aden')::date)) then raise exception 'stock_unavailable' using errcode='22023';end if;
 select jsonb_build_object('address_id',d.id,'recipient',d.recipient,'phone',d.phone,'details',d.details,'area_id',a.id,'area_name',a.name_ar,'region_id',r.id,'region_name',r.name_ar)
 into addr from public.customer_addresses d join public.delivery_areas a on a.id=d.area_id join public.pricing_regions r on r.id=a.region_id
 where d.id=(h.quote->>'address_id')::uuid and d.user_id=actor and d.active and a.active and r.active and r.id=(h.quote->>'region_id')::uuid for share of d,a,r;
 if not found then raise exception 'address_unavailable' using errcode='22023';end if;
 insert into public.customer_orders(customer_id,hold_id,payment_method,currency_code,region_id,quote,address_snapshot,total_yer,total_display)
 values(actor,h.id,method,h.quote->>'currency',(h.quote->>'region_id')::uuid,h.quote,addr,(h.quote->>'total_yer')::numeric,(h.quote->>'total_display')::numeric) returning id into order_key;
 for item in select value from jsonb_array_elements(h.quote->'lines') loop
  v:=(item->>'variant_id')::uuid;
  if (select coalesce(sum(a.quantity),0) from overback_private.checkout_allocations a join public.inventory_lots l on l.id=a.lot_id where a.hold_id=h.id and l.variant_id=v)<>(item->>'quantity')::integer then raise exception 'allocation_mismatch' using errcode='22023';end if;
  select p.name_ar as product_name,w.name_ar as variant_name,w.sku into product from public.catalog_variants w join public.catalog_products p on p.id=w.product_id join public.catalog_categories c on c.id=p.category_id where w.id=v and w.active and p.active and c.active;
  if not found then raise exception 'offer_unavailable' using errcode='22023';end if;
  insert into public.customer_order_lines(order_id,variant_id,product_name,variant_name,sku,quantity,unit_yer,unit_display)
  values(order_key,v,product.product_name,product.variant_name,product.sku,(item->>'quantity')::integer,(item->>'unit_yer')::numeric,(item->>'unit_display')::numeric);
 end loop;
 if h.expires_at<=clock_timestamp() then raise exception 'hold_unavailable' using errcode='22023';end if;
 update overback_private.checkout_holds set converted_at=clock_timestamp() where id=h.id;
 if p_destination is not null then
  insert into public.order_transfers(order_id,destination_id,destination_snapshot,currency_code,expected_amount,proof_due_at)
  values(order_key,destination.id,jsonb_build_object('kind',destination.kind,'provider',destination.provider,'beneficiary',destination.beneficiary,'account_number',destination.account_number,'instructions',destination.instructions,'currency_code',destination.currency_code),h.quote->>'currency',(h.quote->>'total_display')::numeric,clock_timestamp()+interval '24 hours');
 end if;
 insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(order_key,actor,null,'pending_confirmation',case when p_destination is null then 'customer_cod_order' else 'customer_transfer_order' end);
 return order_key;
end $fn$;

create or replace function overback_private.review_transfer(p_order uuid,p_action text,p_reference text,p_amount text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare t public.order_transfers%rowtype;o public.customer_orders%rowtype;ref text:=upper(btrim(p_reference));note text:=btrim(p_note);amount numeric;
begin
 if not overback_private.payment_manager() then raise exception 'payment_access_denied' using errcode='42501';end if;
 if p_action is null or p_action not in ('verify','reject') or note is null or char_length(note) not between 3 and 500 then raise exception 'invalid_review' using errcode='22023';end if;
 -- Common accounting lock before any order, transfer or destination row locks.
 perform pg_advisory_xact_lock(994116);
 if p_action='verify' then perform overback_private.require_commercial_accounting();end if;
 select * into o from public.customer_orders where id=p_order and payment_method='manual_transfer' for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 select * into strict t from public.order_transfers where order_id=o.id for update;
 if p_action='verify' then
  if ref is null or ref !~ '^[A-Z0-9][A-Z0-9._/-]{0,119}$' or p_amount is null or p_amount !~ '^[0-9]{1,24}(\.[0-9]{1,2})?$' then raise exception 'invalid_payment_record' using errcode='22023';end if;
  amount:=p_amount::numeric;
  if t.status='verified' and t.verified_reference=ref and t.verified_amount=amount then return 'verified';end if;
  if o.status<>'pending_confirmation' or t.status<>'submitted' or amount<>t.expected_amount or o.currency_code<>t.currency_code then raise exception 'payment_mismatch' using errcode='22023';end if;
  update public.order_transfers set status='verified',verified_reference=ref,verified_amount=amount,reviewed_by=auth.uid(),reviewed_at=clock_timestamp(),review_note=note where order_id=o.id;
  -- Actual order confirmation remains a separate authorized sales operation.
  return 'verified';
 else
  if t.status='rejected' then return 'rejected';end if;
  if o.status<>'pending_confirmation' or t.status not in ('awaiting_proof','submitted') then raise exception 'invalid_transfer_state' using errcode='22023';end if;
  -- Do not reject a not-yet-submitted receipt during its upload window.
  if t.status='awaiting_proof' and (t.proof_due_at>clock_timestamp() or exists(select 1 from storage.objects s where s.bucket_id='payment-receipts' and s.name=o.id::text||'/receipt')) then raise exception 'proof_window_open' using errcode='22023';end if;
  update public.order_transfers set status='rejected',reviewed_by=auth.uid(),reviewed_at=clock_timestamp(),review_note=note where order_id=o.id;
  update public.customer_orders set status='cancelled',updated_at=clock_timestamp() where id=o.id;
  update overback_private.checkout_holds set released_at=coalesce(released_at,clock_timestamp()) where id=o.hold_id;
  insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(o.id,auth.uid(),o.status,'cancelled','transfer_rejected_no_funds');
  return 'rejected';
 end if;
end $fn$;

create or replace function overback_private.dispatch_order(p_order uuid)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype; h overback_private.checkout_holds%rowtype;
 assignment_row public.delivery_assignments%rowtype; issue overback_private.order_stock_issues%rowtype;
 bal public.inventory_balances%rowtype; item record; batch record;
 v uuid; cumulative bigint; previous_cost numeric; cumulative_cost numeric; part_cost numeric;
begin
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'dispatch_requires_read_committed' using errcode='25000';end if;
 perform overback_private.require_commercial_accounting();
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
 perform overback_private.require_commercial_accounting();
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

create or replace function overback_private.record_delivery(p_order uuid,p_outcome text,p_amount text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype;i overback_private.order_stock_issues%rowtype;
 prior overback_private.delivery_outcomes%rowtype; why text:=btrim(p_note); amount numeric;
begin
 if not overback_private.courier_access() then raise exception 'courier_access_denied' using errcode='42501';end if;
 if p_outcome is null or p_outcome not in ('delivered','delivery_failed') or why is null or char_length(why) not between 3 and 500 or p_amount is null or p_amount !~ '^[0-9]{1,24}(\.[0-9]{1,2})?$' then raise exception 'invalid_delivery' using errcode='22023';end if;
 amount:=p_amount::numeric;
 perform overback_private.require_commercial_accounting();
 select * into o from public.customer_orders where id=p_order for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 select * into i from overback_private.order_stock_issues where order_id=o.id and courier_id=auth.uid();
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 if amount<>(case when p_outcome='delivered' and o.payment_method='cash_on_delivery' then o.total_display else 0 end) then raise exception 'collection_mismatch' using errcode='22023';end if;
 select * into prior from overback_private.delivery_outcomes where order_id=o.id;
 if found then
  if prior.outcome=p_outcome and prior.note=why and prior.courier_id=auth.uid() then return prior.outcome;end if;
  raise exception 'delivery_conflict' using errcode='22023';
 end if;
 if o.status<>'out_for_delivery' or i.returned_at is not null then raise exception 'invalid_order_state' using errcode='22023';end if;
 if o.payment_method='manual_transfer' and not exists(select 1 from public.order_transfers t where t.order_id=o.id and t.status='verified') then raise exception 'payment_not_verified' using errcode='22023';end if;
 insert into overback_private.delivery_outcomes(order_id,courier_id,outcome,note) values(o.id,auth.uid(),p_outcome,why);
 if p_outcome='delivered' and o.payment_method='cash_on_delivery' then
  insert into overback_private.courier_collections(order_id,courier_id,currency_code,amount,amount_yer) values(o.id,auth.uid(),o.currency_code,amount,case when exists(select 1 from overback_private.accounting_cutover) then (select v.total_value from overback_private.delivery_accounting_values(o.id) v) else o.total_yer end);
 end if;
 update public.customer_orders set status=p_outcome,updated_at=clock_timestamp() where id=o.id;
 insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(o.id,auth.uid(),o.status,p_outcome,'courier_outcome');
 return p_outcome;
end $fn$;

create or replace function overback_private.owner_change_finance_account_state(p_request uuid,p_account uuid,p_state text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
begin
 if not overback_private.payment_manager() or not exists(select 1 from public.staff_memberships where user_id=auth.uid() and active and role='owner') then raise exception 'owner_required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(994116);
 perform pg_advisory_xact_lock(994115);
 -- Even a disabled destination may still have an unsettled customer receipt.
 if p_state='closed' and not exists(select 1 from overback_private.finance_account_events where request_id=p_request)
 and exists(select 1 from overback_private.finance_destination_links l join public.order_transfers t on t.destination_id=l.destination_id
 join public.customer_orders o on o.id=t.order_id where l.subaccount_id=p_account and t.status in ('awaiting_proof','submitted','verified') and o.status not in ('cancelled','delivered'))
 then raise exception 'account_has_pending_transfer' using errcode='22023';end if;
 if p_state='closed' and exists(select 1 from overback_private.accounting_cutover)
 and not exists(select 1 from overback_private.finance_account_events where request_id=p_request)
 and exists(select 1 from overback_private.finance_subaccounts s join public.currencies c on c.code=s.currency_code and c.enabled where s.id=p_account and s.kind='cash' and overback_private.finance_account_state(s.id)='active' and not exists(select 1 from overback_private.finance_subaccounts t where t.id<>s.id and t.kind='cash' and t.currency_code=s.currency_code and overback_private.finance_account_state(t.id)='active'))
 then raise exception 'last_active_cash_account' using errcode='22023';end if;
 return overback_private.change_finance_account_state(p_request,p_account,p_state,p_note);
end $fn$;

-- Global lock order: 994116 then 994115, before destination/configuration row locks.
create or replace function overback_private.lock_finance_destination_edit()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin perform pg_advisory_xact_lock(994116);perform pg_advisory_xact_lock(994115);return null;end $fn$;
create function overback_private.lock_accounting_config()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin perform pg_advisory_xact_lock(994116);return null;end $fn$;
revoke all on function overback_private.lock_accounting_config() from public,anon,authenticated;
create trigger accounting_currency_lock before update on public.currencies for each statement execute function overback_private.lock_accounting_config();
create trigger accounting_supplier_lock before insert or update on public.inventory_suppliers for each statement execute function overback_private.lock_accounting_config();

create function overback_private.guard_active_destination_accounting()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if new.active and exists(select 1 from overback_private.accounting_cutover) and not exists(
 select 1 from overback_private.finance_destination_links l join overback_private.finance_subaccounts s on s.id=l.subaccount_id
 where l.destination_id=new.id and s.kind=new.kind and s.currency_code=new.currency_code and overback_private.finance_account_state(s.id)='active')
 then raise exception 'active_destination_requires_account' using errcode='22023';end if;
 return new;
end $fn$;
revoke all on function overback_private.guard_active_destination_accounting() from public,anon,authenticated;
create trigger active_destination_accounting_guard before insert or update on public.payment_destinations for each row execute function overback_private.guard_active_destination_accounting();

-- Changing enabled currencies needs a separate qualified currency onboarding/retirement workflow.
create function overback_private.guard_currency_accounting()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if new.enabled is distinct from old.enabled and exists(select 1 from overback_private.accounting_cutover) then raise exception 'currency_change_requires_review' using errcode='22023';end if;
 return new;
end $fn$;
revoke all on function overback_private.guard_currency_accounting() from public,anon,authenticated;
create trigger accounting_currency_guard before update of enabled on public.currencies for each row execute function overback_private.guard_currency_accounting();

-- Read-only preflight. Recompute under locks in the activation transaction; never trust UI flags.
create function overback_private.accounting_readiness()
returns jsonb language plpgsql stable security invoker set search_path='' as $fn$
declare p uuid; j uuid; snap jsonb; reasons text[]:='{}'; already boolean;
begin
 select exists(select 1 from overback_private.accounting_cutover) into already;
 select op.proposal_id,op.journal_id,o.inventory_snapshot into p,j,snap from overback_private.opening_postings op join overback_private.opening_proposals o on o.id=op.proposal_id;
 if already then return jsonb_build_object('enabled',true,'ready',false,'opening_proposal_id',p,'blockers','[]'::jsonb);end if;
 if p is null then reasons:=array_append(reasons,'opening_not_posted');
 else
  if snap is distinct from overback_private.opening_stock_snapshot() then reasons:=array_append(reasons,'inventory_snapshot_changed');end if;
  if not exists(select 1 from overback_private.ledger_journals where id=j and source_type='opening_balance' and source_id=p and reversal_of is null) or exists(select 1 from overback_private.ledger_journals where reversal_of=j) then reasons:=array_append(reasons,'opening_journal_invalid');end if;
  if exists(select 1 from overback_private.ledger_journals x where x.id<>j and x.reversal_of is null and not exists(select 1 from overback_private.ledger_journals r where r.reversal_of=x.id)) then reasons:=array_append(reasons,'unexpected_journal_activity');end if;
  if exists(select 1 from overback_private.finance_subledger_lines s where s.journal_id=j and overback_private.finance_account_state(s.subaccount_id)<>'active') then reasons:=array_append(reasons,'opening_account_not_active');end if;
 end if;
 if exists(select 1 from public.customer_orders where status<>'cancelled') or exists(select 1 from public.order_transfers where status='verified') or exists(select 1 from overback_private.order_stock_issues) or exists(select 1 from overback_private.courier_collections) then reasons:=array_append(reasons,'commercial_history_requires_reconciliation');end if;
 if exists(select 1 from overback_private.checkout_holds where released_at is null and converted_at is null and expires_at>statement_timestamp()) then reasons:=array_append(reasons,'active_checkout_holds');end if;
 if exists(select 1 from public.payment_destinations d where d.active and not exists(select 1 from overback_private.finance_destination_links l join overback_private.finance_subaccounts a on a.id=l.subaccount_id where l.destination_id=d.id and a.kind=d.kind and a.currency_code=d.currency_code and overback_private.finance_account_state(a.id)='active')) then reasons:=array_append(reasons,'unmapped_active_destination');end if;
 if exists(select 1 from public.currencies c where c.enabled and not exists(select 1 from overback_private.finance_subaccounts a where a.kind='cash' and a.currency_code=c.code and overback_private.finance_account_state(a.id)='active')) then reasons:=array_append(reasons,'missing_active_cash_currency');end if;
 if exists(select 1 from public.inventory_suppliers s where s.active and not exists(select 1 from overback_private.finance_subaccounts a where a.supplier_id=s.id and a.kind='supplier' and a.currency_code='YER' and overback_private.finance_account_state(a.id)='active')) then reasons:=array_append(reasons,'missing_active_supplier_account');end if;
 if (select coalesce(sum(stock_value_yer),0) from public.inventory_balances)<>(select coalesce(sum(debit_yer-credit_yer),0) from overback_private.ledger_lines where account_code='1200') then reasons:=array_append(reasons,'inventory_control_mismatch');end if;
 if exists(select 1 from overback_private.ledger_accounts a where a.code in ('1100','1110','2100') and
 (select coalesce(sum(l.debit_yer-l.credit_yer),0) from overback_private.ledger_lines l where l.account_code=a.code) <>
 (select coalesce(sum(l.debit_yer-l.credit_yer),0) from overback_private.finance_subledger_lines s join overback_private.ledger_lines l using(journal_id,line_no) where l.account_code=a.code))
 then reasons:=array_append(reasons,'finance_control_mismatch');end if;
 if (select coalesce(sum(debit_yer-credit_yer),0) from overback_private.ledger_lines)<>0 then reasons:=array_append(reasons,'ledger_unbalanced');end if;
 return jsonb_build_object('enabled',false,'ready',cardinality(reasons)=0,'opening_proposal_id',p,'blockers',to_jsonb(reasons));
end $fn$;
revoke all on function overback_private.accounting_readiness() from public,anon,authenticated;
create function overback_private.read_accounting_readiness()
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin if not overback_private.payment_manager() then raise exception 'finance_access_denied' using errcode='42501';end if;return overback_private.accounting_readiness();end $fn$;
revoke all on function overback_private.read_accounting_readiness() from public,anon,authenticated;
grant execute on function overback_private.read_accounting_readiness() to authenticated;
create function public.overback_accounting_readiness()
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.read_accounting_readiness() $fn$;
revoke all on function public.overback_accounting_readiness() from public,anon,authenticated;
grant execute on function public.overback_accounting_readiness() to authenticated;

create function overback_private.enable_accounting(p_proposal uuid)
returns boolean language plpgsql volatile security invoker set search_path='' as $fn$
declare current_row overback_private.accounting_cutover%rowtype; ready jsonb;
begin
 if not overback_private.payment_manager() or not exists(select 1 from public.staff_memberships where user_id=auth.uid() and active and role='owner') then raise exception 'owner_required' using errcode='42501';end if;
 if p_proposal is null then raise exception 'opening_proposal_required' using errcode='22023';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'accounting_requires_read_committed' using errcode='25000';end if;
 perform pg_advisory_xact_lock(994116);
 perform pg_advisory_xact_lock(994115);
 select * into current_row from overback_private.accounting_cutover;
 if found then
  if current_row.opening_proposal_id<>p_proposal then raise exception 'cutover_conflict' using errcode='22023';end if;
  return true;
 end if;
 lock table public.inventory_balances,public.inventory_lots in share mode;
 ready:=overback_private.accounting_readiness();
 if ready->>'ready'<>'true' or ready->>'opening_proposal_id' is distinct from p_proposal::text then raise exception 'accounting_not_ready' using errcode='22023';end if;
 insert into overback_private.accounting_cutover(opening_proposal_id,enabled_by) values(p_proposal,auth.uid());
 return true;
end $fn$;
revoke all on function overback_private.enable_accounting(uuid) from public,anon,authenticated;
