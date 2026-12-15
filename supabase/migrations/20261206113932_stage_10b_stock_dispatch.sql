-- Candidate only: do not apply or expose in preview until delivery, returns and settlement are reviewed.
alter table public.customer_orders drop constraint customer_orders_status_check;
alter table public.customer_orders add constraint customer_orders_status_check check(status in ('pending_confirmation','confirmed','preparing','ready_for_dispatch','out_for_delivery','returned_to_warehouse','cancelled'));
alter table public.inventory_movements drop constraint inventory_movements_kind_check;
alter table public.inventory_movements add constraint inventory_movements_kind_check check(kind in ('receipt','stocktake','damage','order_issue','order_return'));
-- An immutable cost snapshot per issued lot; a single shipment and reversal per order.
create table overback_private.order_stock_issues(
 order_id uuid primary key references public.customer_orders(id) on delete restrict,
 courier_id uuid not null references public.staff_memberships(user_id) on delete restrict,
 issue_request_id uuid not null unique default gen_random_uuid(),
 issued_by uuid not null,
 issued_at timestamptz not null default clock_timestamp(),
 return_request_id uuid unique,
 returned_by uuid,
 returned_at timestamptz,
 return_reason text,
 check((returned_at is null and return_request_id is null and returned_by is null and return_reason is null) or (returned_at is not null and return_request_id is not null and returned_by is not null and char_length(btrim(return_reason)) between 3 and 500))
);
create table overback_private.order_stock_issue_lines(
 order_id uuid not null references overback_private.order_stock_issues(order_id) on delete restrict,
 lot_id uuid not null references public.inventory_lots(id) on delete restrict,
 variant_id uuid not null references public.catalog_variants(id) on delete restrict,
 quantity integer not null check(quantity between 1 and 99),
 cost_yer numeric(26,6) not null check(cost_yer>=0),
 primary key(order_id,lot_id)
);
alter table overback_private.order_stock_issues enable row level security;
alter table overback_private.order_stock_issue_lines enable row level security;
revoke all on overback_private.order_stock_issues,overback_private.order_stock_issue_lines from public,anon,authenticated;

create function overback_private.dispatch_order(p_order uuid)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype; h overback_private.checkout_holds%rowtype;
 assignment_row public.delivery_assignments%rowtype; issue overback_private.order_stock_issues%rowtype;
 bal public.inventory_balances%rowtype; item record; batch record;
 v uuid; cumulative bigint; previous_cost numeric; cumulative_cost numeric; part_cost numeric;
begin
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'dispatch_requires_read_committed' using errcode='25000';end if;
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
revoke all on function overback_private.dispatch_order(uuid) from public,anon,authenticated;
grant execute on function overback_private.dispatch_order(uuid) to authenticated;
create function public.overback_dispatch_order(p_order uuid)
returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.dispatch_order(p_order) $fn$;
revoke all on function public.overback_dispatch_order(uuid) from public,anon,authenticated;
grant execute on function public.overback_dispatch_order(uuid) to authenticated;

-- Full inspected physical return only. This does NOT cancel/refund a paid order or settle a courier.
-- Damaged/partial returns and refunds need a separate reviewed workflow before release.
create function overback_private.return_dispatched_order(p_order uuid,p_reason text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype; issue overback_private.order_stock_issues%rowtype;
 item record; v uuid; why text:=btrim(p_reason);
begin
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'dispatch_requires_read_committed' using errcode='25000';end if;
 if why is null or char_length(why) not between 3 and 500 then raise exception 'invalid_return_reason' using errcode='22023';end if;
 select * into o from public.customer_orders where id=p_order for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 select * into issue from overback_private.order_stock_issues where order_id=o.id for update;
 if not found then raise exception 'issue_unavailable' using errcode='22023';end if;
 if issue.returned_at is not null then
  if o.status='returned_to_warehouse' and issue.return_reason=why then return o.status;end if;
  raise exception 'return_conflict' using errcode='22023';
 end if;
 if o.status<>'out_for_delivery' then raise exception 'invalid_order_state' using errcode='22023';end if;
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
revoke all on function overback_private.return_dispatched_order(uuid,text) from public,anon,authenticated;
grant execute on function overback_private.return_dispatched_order(uuid,text) to authenticated;
create function public.overback_return_dispatched_order(p_order uuid,p_reason text)
returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.return_dispatched_order(p_order,p_reason) $fn$;
revoke all on function public.overback_return_dispatched_order(uuid,text) from public,anon,authenticated;
grant execute on function public.overback_return_dispatched_order(uuid,text) to authenticated;

-- Minimal warehouse work queue: do not grant inventory staff general access to customer orders.
create function overback_private.dispatch_queue(p_status text,p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if p_status is null or p_status not in ('ready_for_dispatch','out_for_delivery','returned_to_warehouse') or p_page is null or p_page not between 0 and 10000 then raise exception 'invalid_queue' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q)) from (
  select o.id as order_id,o.status,o.address_snapshot->>'area_name' as area_name,o.created_at,
   a.courier_id,coalesce(p.display_name,u.email) as courier_label,
   coalesce(m.active and m.role='courier' and u.email_confirmed_at is not null and not u.is_anonymous and (u.banned_until is null or u.banned_until<=now()),false) as courier_available,
   (select coalesce(jsonb_agg(jsonb_build_object('variant_id',l.variant_id,'product_name',l.product_name,'variant_name',l.variant_name,'sku',l.sku,'quantity',l.quantity) order by l.variant_id),'[]'::jsonb) from public.customer_order_lines l where l.order_id=o.id) as lines
  from public.customer_orders o left join public.delivery_assignments a on a.order_id=o.id
  left join public.staff_memberships m on m.user_id=a.courier_id left join auth.users u on u.id=a.courier_id
  left join public.customer_profiles p on p.user_id=a.courier_id
  where o.status=p_status order by o.created_at,o.id limit 21 offset p_page*20
 )q),'[]'::jsonb);
end $fn$;
revoke all on function overback_private.dispatch_queue(text,integer) from public,anon,authenticated;
grant execute on function overback_private.dispatch_queue(text,integer) to authenticated;
create function public.overback_dispatch_queue(p_status text,p_page integer)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.dispatch_queue(p_status,p_page) $fn$;
revoke all on function public.overback_dispatch_queue(text,integer) from public,anon,authenticated;
grant execute on function public.overback_dispatch_queue(text,integer) to authenticated;
