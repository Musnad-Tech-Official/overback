-- 12E.1 candidate: phone / WhatsApp COD orders with no fabricated auth user.
-- Keep online order ownership; the nullable identity is restricted to manual source.
alter table public.customer_orders alter column customer_id drop not null;
alter table public.customer_orders add column source text not null default 'online';
alter table public.customer_orders add constraint customer_order_source_identity check(
 (source='online' and customer_id is not null) or
 (source in ('phone','whatsapp') and customer_id is null and payment_method='cash_on_delivery'));
alter table overback_private.checkout_holds alter column user_id drop not null;
create unique index manual_checkout_request_unique on overback_private.checkout_holds(request_id) where user_id is null;
create function overback_private.assert_order_hold_identity()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare h overback_private.checkout_holds%rowtype;
begin
 select * into strict h from overback_private.checkout_holds where id=new.hold_id;
 if h.user_id is distinct from new.customer_id or (new.source<>'online' and (h.request_id is distinct from new.id or h.quote->>'address_id' is distinct from new.id::text)) then raise exception 'order_hold_identity_mismatch' using errcode='23514';end if;
 return new;
end $fn$;
revoke all on function overback_private.assert_order_hold_identity() from public,anon,authenticated;
create trigger order_hold_identity before insert or update of hold_id,customer_id,source on public.customer_orders for each row execute function overback_private.assert_order_hold_identity();
-- Manual snapshot's address_id is the order/request UUID, not a customer_addresses row.
create function overback_private.manual_order_quote(p_id uuid,p_area uuid,p_currency text,p_lines jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare area public.delivery_areas%rowtype; item jsonb; v uuid; qty integer; offer record;
 rate numeric:=1; rate_key uuid; base numeric:=0; display numeric:=0; delivery numeric; available bigint;
 seen uuid[]:='{}'; snapshots jsonb:='[]';
begin
 if not overback_private.order_manager() then raise exception 'manual_order_access_denied' using errcode='42501';end if;
 if p_id is null or p_area is null or p_currency is null or p_currency not in ('YER','SAR','USD') or jsonb_typeof(p_lines) is distinct from 'array' then raise exception 'invalid_quote' using errcode='22023';end if;
 if jsonb_array_length(p_lines) not between 1 and 30 or octet_length(p_lines::text)>10000 then raise exception 'invalid_quote' using errcode='22023';end if;
 select a.* into area from public.delivery_areas a join public.pricing_regions r on r.id=a.region_id
 where a.id=p_area and a.active and r.active;
 if not found then raise exception 'address_unavailable' using errcode='22023';end if;
 perform 1 from public.currencies where code=p_currency and enabled;
 if not found then raise exception 'currency_unavailable' using errcode='22023';end if;
 if p_currency<>'YER' then
 select yer_per_unit,rate_id into rate,rate_key from public.current_exchange_rates where region_id=area.region_id and currency_code=p_currency;
 if not found then raise exception 'currency_unavailable' using errcode='22023';end if;
 end if;
 for item in select value from jsonb_array_elements(p_lines) loop
 if jsonb_typeof(item) is distinct from 'object' or coalesce(item->>'quantity','') !~ '^[1-9][0-9]?$' then raise exception 'invalid_line' using errcode='22023';end if;
 v:=(item->>'variant_id')::uuid;qty:=(item->>'quantity')::integer;
 if v is null or v=any(seen) then raise exception 'duplicate_or_missing_variant' using errcode='22023';end if;
 seen:=array_append(seen,v);
 select o.* into offer from public.catalog_offers o where o.variant_id=v and o.region_id=area.region_id and o.currency_code=p_currency;
 if not found then raise exception 'offer_unavailable' using errcode='22023';end if;
 select coalesce(sum(greatest(l.quantity-overback_private.held_quantity(l.id),0)),0) into available from public.inventory_lots l where l.variant_id=v and (l.expires_on is null or l.expires_on >= (statement_timestamp() at time zone 'Asia/Aden')::date);
 if available<qty then raise exception 'insufficient_stock' using errcode='22023';end if;
 base:=base+offer.price_yer::numeric*qty;display:=display+offer.display_price::numeric*qty;
 snapshots:=snapshots||jsonb_build_array(jsonb_build_object('variant_id',v,'quantity',qty,'unit_yer',offer.price_yer,'unit_display',offer.display_price));
 end loop;
 delivery:=case when p_currency='YER' then area.fee_yer else round(area.fee_yer/rate,2) end;
 return jsonb_build_object('region_id',area.region_id,'address_id',p_id,'currency',p_currency,'rate_id',rate_key,'yer_per_unit',rate::text,'lines',snapshots,
 'products_yer',base::text,'delivery_yer',area.fee_yer::text,'total_yer',(base+area.fee_yer)::text,
 'products_display',display::text,'delivery_display',delivery::text,'total_display',(display+delivery)::text,'reserved',false);
end $fn$;
revoke all on function overback_private.manual_order_quote(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function overback_private.manual_order_quote(uuid,uuid,text,jsonb) to authenticated;
create function public.overback_manual_order_quote(p_id uuid,p_area uuid,p_currency text,p_lines jsonb)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.manual_order_quote(p_id,p_area,p_currency,p_lines) $fn$;
revoke all on function public.overback_manual_order_quote(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.overback_manual_order_quote(uuid,uuid,text,jsonb) to authenticated;

create function overback_private.place_manual_order(p_id uuid,p_source text,p_area uuid,p_recipient text,p_phone text,p_details text,p_currency text,p_lines jsonb,p_quote jsonb)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare prior public.customer_orders%rowtype; h overback_private.checkout_holds%rowtype;
 q jsonb;addr jsonb;hold_key uuid;until_at timestamptz;v uuid;item jsonb;batch record;product record;remaining integer;take_qty integer;
begin
 if not overback_private.order_manager() then raise exception 'manual_order_access_denied' using errcode='42501';end if;
 if p_id is null or p_source is null or p_source not in ('phone','whatsapp') or p_area is null or p_recipient is null or char_length(btrim(p_recipient)) not between 1 and 100 or p_phone is null or p_phone !~ '^[+]?[0-9]{7,15}$' or p_details is null or char_length(btrim(p_details)) not between 5 and 500
 or jsonb_typeof(p_lines) is distinct from 'array' or jsonb_typeof(p_quote) is distinct from 'object' or octet_length(p_quote::text)>20000 then raise exception 'invalid_manual_order' using errcode='22023';end if;
 if jsonb_array_length(p_lines) not between 1 and 30 or octet_length(p_lines::text)>10000 then raise exception 'invalid_manual_order' using errcode='22023';end if;
 perform overback_private.require_commercial_accounting();
 select * into prior from public.customer_orders where id=p_id;
 if found then
  select * into strict h from overback_private.checkout_holds where id=prior.hold_id;
  if prior.source is distinct from p_source or prior.customer_id is not null or prior.currency_code is distinct from p_currency or prior.address_snapshot->>'area_id' is distinct from p_area::text
  or prior.address_snapshot->>'recipient' is distinct from btrim(p_recipient) or prior.address_snapshot->>'phone' is distinct from p_phone or prior.address_snapshot->>'details' is distinct from btrim(p_details)
  or h.request_lines is distinct from p_lines or prior.quote is distinct from p_quote or not exists(select 1 from overback_private.order_events e where e.order_id=prior.id and e.actor_id=auth.uid() and e.reason='staff_manual_order')
  then raise exception 'manual_order_request_conflict' using errcode='22023';end if;
  return prior.id;
 end if;
 if not exists(select 1 from overback_private.finance_subaccounts s where s.kind='cash' and s.currency_code=p_currency and overback_private.finance_account_state(s.id)='active') then raise exception 'collection_cash_account_unavailable' using errcode='22023';end if;
 for v in select distinct (value->>'variant_id')::uuid from jsonb_array_elements(p_lines) order by 1 loop
  update public.inventory_balances set quantity=quantity where variant_id=v;
  if not found then raise exception 'insufficient_stock' using errcode='22023';end if;
 end loop;
 if (statement_timestamp() at time zone 'Asia/Aden')::date<>(clock_timestamp() at time zone 'Asia/Aden')::date then raise exception 'retry_hold' using errcode='22023';end if;
 select jsonb_build_object('address_id',p_id,'recipient',btrim(p_recipient),'phone',p_phone,'details',btrim(p_details),'area_id',a.id,'area_name',a.name_ar,'region_id',r.id,'region_name',r.name_ar)
 into addr from public.delivery_areas a join public.pricing_regions r on r.id=a.region_id where a.id=p_area and a.active and r.active for share of a,r;
 if not found then raise exception 'address_unavailable' using errcode='22023';end if;
 q:=overback_private.manual_order_quote(p_id,p_area,p_currency,p_lines);
 if q is distinct from p_quote then raise exception 'quote_changed' using errcode='22023';end if;
 until_at:=least(clock_timestamp()+interval '15 minutes',((clock_timestamp() at time zone 'Asia/Aden')::date+1)::timestamp at time zone 'Asia/Aden');
 if until_at<=clock_timestamp() then raise exception 'retry_hold' using errcode='22023';end if;
 insert into overback_private.checkout_holds(user_id,request_id,quote,request_lines,expires_at) values(null,p_id,q,p_lines,until_at) returning id into hold_key;
 for item in select value from jsonb_array_elements(q->'lines') loop
  v:=(item->>'variant_id')::uuid;remaining:=(item->>'quantity')::integer;
  for batch in select l.id,l.quantity-overback_private.held_quantity(l.id) as free_qty from public.inventory_lots l where l.variant_id=v and l.quantity>0 and (l.expires_on is null or l.expires_on >=(statement_timestamp() at time zone 'Asia/Aden')::date) order by l.expires_on nulls last,l.received_at,l.id for update of l loop
   take_qty:=least(remaining,greatest(batch.free_qty,0))::integer;
   if take_qty>0 then insert into overback_private.checkout_allocations(hold_id,lot_id,quantity) values(hold_key,batch.id,take_qty);remaining:=remaining-take_qty;end if;
   exit when remaining=0;
  end loop;
  if remaining<>0 then raise exception 'insufficient_stock' using errcode='22023';end if;
 end loop;
 insert into public.customer_orders(id,customer_id,hold_id,source,payment_method,currency_code,region_id,quote,address_snapshot,total_yer,total_display)
 values(p_id,null,hold_key,p_source,'cash_on_delivery',p_currency,(q->>'region_id')::uuid,q,addr,(q->>'total_yer')::numeric,(q->>'total_display')::numeric);
 for item in select value from jsonb_array_elements(q->'lines') loop
  v:=(item->>'variant_id')::uuid;
  select p.name_ar as product_name,w.name_ar as variant_name,w.sku into product from public.catalog_variants w join public.catalog_products p on p.id=w.product_id join public.catalog_categories c on c.id=p.category_id where w.id=v and w.active and p.active and c.active;
  if not found then raise exception 'offer_unavailable' using errcode='22023';end if;
  insert into public.customer_order_lines(order_id,variant_id,product_name,variant_name,sku,quantity,unit_yer,unit_display) values(p_id,v,product.product_name,product.variant_name,product.sku,(item->>'quantity')::integer,(item->>'unit_yer')::numeric,(item->>'unit_display')::numeric);
 end loop;
 if until_at<=clock_timestamp() then raise exception 'retry_hold' using errcode='22023';end if;
 update overback_private.checkout_holds set converted_at=clock_timestamp() where id=hold_key;
 insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(p_id,auth.uid(),null,'pending_confirmation','staff_manual_order');
 return p_id;
end $fn$;
revoke all on function overback_private.place_manual_order(uuid,text,uuid,text,text,text,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function overback_private.place_manual_order(uuid,text,uuid,text,text,text,text,jsonb,jsonb) to authenticated;
create function public.overback_place_manual_order(p_id uuid,p_source text,p_area uuid,p_recipient text,p_phone text,p_details text,p_currency text,p_lines jsonb,p_quote jsonb)
returns uuid language sql volatile security invoker set search_path='' as $fn$ select overback_private.place_manual_order(p_id,p_source,p_area,p_recipient,p_phone,p_details,p_currency,p_lines,p_quote) $fn$;
revoke all on function public.overback_place_manual_order(uuid,text,uuid,text,text,text,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.overback_place_manual_order(uuid,text,uuid,text,text,text,text,jsonb,jsonb) to authenticated;

-- Dispatch still uses the same allocation and accounting implementation; null-safe identity for manual holds.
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
 if not found or h.converted_at is null or h.released_at is not null or h.user_id is distinct from o.customer_id then raise exception 'allocation_unavailable' using errcode='22023';end if;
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
