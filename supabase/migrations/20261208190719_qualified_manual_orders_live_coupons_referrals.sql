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


-- 12E.4 candidate: staff-entered transfers share online receipt review/ledger.
alter table public.customer_orders drop constraint customer_order_source_identity;
alter table public.customer_orders add constraint customer_order_source_identity check(
 (source='online' and customer_id is not null) or
 (source in ('phone','whatsapp') and customer_id is null and payment_method in ('cash_on_delivery','manual_transfer')));
create function overback_private.place_staff_order(p_id uuid,p_source text,p_area uuid,p_recipient text,p_phone text,p_details text,p_currency text,p_lines jsonb,p_quote jsonb,p_destination uuid)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare prior public.customer_orders%rowtype; h overback_private.checkout_holds%rowtype;
 q jsonb;addr jsonb;hold_key uuid;until_at timestamptz;v uuid;item jsonb;batch record;product record;remaining integer;take_qty integer;destination public.payment_destinations%rowtype;method text;
begin
 if not overback_private.order_manager() then raise exception 'manual_order_access_denied' using errcode='42501';end if;
 if p_id is null or p_source is null or p_source not in ('phone','whatsapp') or p_area is null or p_recipient is null or char_length(btrim(p_recipient)) not between 1 and 100 or p_phone is null or p_phone !~ '^[+]?[0-9]{7,15}$' or p_details is null or char_length(btrim(p_details)) not between 5 and 500
 or jsonb_typeof(p_lines) is distinct from 'array' or jsonb_typeof(p_quote) is distinct from 'object' or octet_length(p_quote::text)>20000 then raise exception 'invalid_manual_order' using errcode='22023';end if;
 if jsonb_array_length(p_lines) not between 1 and 30 or octet_length(p_lines::text)>10000 then raise exception 'invalid_manual_order' using errcode='22023';end if;
 perform overback_private.require_commercial_accounting();
 perform pg_advisory_xact_lock(994115);
 method:=case when p_destination is null then 'cash_on_delivery' else 'manual_transfer' end;
 select * into prior from public.customer_orders where id=p_id;
 if found then
  select * into strict h from overback_private.checkout_holds where id=prior.hold_id;
  if prior.payment_method is distinct from method or (p_destination is not null and not exists(select 1 from public.order_transfers t where t.order_id=prior.id and t.destination_id=p_destination)) or prior.source is distinct from p_source or prior.customer_id is not null or prior.currency_code is distinct from p_currency or prior.address_snapshot->>'area_id' is distinct from p_area::text
  or prior.address_snapshot->>'recipient' is distinct from btrim(p_recipient) or prior.address_snapshot->>'phone' is distinct from p_phone or prior.address_snapshot->>'details' is distinct from btrim(p_details)
  or h.request_lines is distinct from p_lines or prior.quote is distinct from p_quote or not exists(select 1 from overback_private.order_events e where e.order_id=prior.id and e.actor_id=auth.uid() and e.reason='staff_manual_order')
  then raise exception 'manual_order_request_conflict' using errcode='22023';end if;
  return prior.id;
 end if;
 if p_destination is not null then
  select * into destination from public.payment_destinations d where d.id=p_destination and d.active and d.currency_code=p_currency and (d.region_id is null or exists(select 1 from public.delivery_areas a where a.id=p_area and a.region_id=d.region_id)) for share;
  if not found then raise exception 'payment_destination_unavailable' using errcode='22023';end if;
  if not exists(select 1 from overback_private.finance_destination_links l join overback_private.finance_subaccounts s on s.id=l.subaccount_id where l.destination_id=destination.id and s.kind=destination.kind and s.currency_code=destination.currency_code and overback_private.finance_account_state(s.id)='active') then raise exception 'payment_destination_account_unavailable' using errcode='22023';end if;
 elsif not exists(select 1 from overback_private.finance_subaccounts s where s.kind='cash' and s.currency_code=p_currency and overback_private.finance_account_state(s.id)='active') then raise exception 'collection_cash_account_unavailable' using errcode='22023';
 end if;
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
 values(p_id,null,hold_key,p_source,method,p_currency,(q->>'region_id')::uuid,q,addr,(q->>'total_yer')::numeric,(q->>'total_display')::numeric);
 for item in select value from jsonb_array_elements(q->'lines') loop
  v:=(item->>'variant_id')::uuid;
  select p.name_ar as product_name,w.name_ar as variant_name,w.sku into product from public.catalog_variants w join public.catalog_products p on p.id=w.product_id join public.catalog_categories c on c.id=p.category_id where w.id=v and w.active and p.active and c.active;
  if not found then raise exception 'offer_unavailable' using errcode='22023';end if;
  insert into public.customer_order_lines(order_id,variant_id,product_name,variant_name,sku,quantity,unit_yer,unit_display) values(p_id,v,product.product_name,product.variant_name,product.sku,(item->>'quantity')::integer,(item->>'unit_yer')::numeric,(item->>'unit_display')::numeric);
 end loop;
 if until_at<=clock_timestamp() then raise exception 'retry_hold' using errcode='22023';end if;
 update overback_private.checkout_holds set converted_at=clock_timestamp() where id=hold_key;
 if p_destination is not null then
  insert into public.order_transfers(order_id,destination_id,destination_snapshot,currency_code,expected_amount,proof_due_at)
  values(p_id,destination.id,jsonb_build_object('kind',destination.kind,'provider',destination.provider,'beneficiary',destination.beneficiary,'account_number',destination.account_number,'instructions',destination.instructions,'currency_code',destination.currency_code),p_currency,(q->>'total_display')::numeric,clock_timestamp()+interval '24 hours');
 end if;
 insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(p_id,auth.uid(),null,'pending_confirmation','staff_manual_order');
 return p_id;
end $fn$;

revoke all on function overback_private.place_staff_order(uuid,text,uuid,text,text,text,text,jsonb,jsonb,uuid) from public,anon,authenticated;
create or replace function overback_private.place_manual_order(p_id uuid,p_source text,p_area uuid,p_recipient text,p_phone text,p_details text,p_currency text,p_lines jsonb,p_quote jsonb)
returns uuid language sql volatile security definer set search_path='' as $fn$ select overback_private.place_staff_order(p_id,p_source,p_area,p_recipient,p_phone,p_details,p_currency,p_lines,p_quote,null) $fn$;
create function overback_private.place_manual_transfer(p_id uuid,p_source text,p_area uuid,p_recipient text,p_phone text,p_details text,p_currency text,p_lines jsonb,p_quote jsonb,p_destination uuid)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
begin
 if p_destination is null then raise exception 'payment_destination_required' using errcode='22023';end if;
 return overback_private.place_staff_order(p_id,p_source,p_area,p_recipient,p_phone,p_details,p_currency,p_lines,p_quote,p_destination);
end $fn$;
revoke all on function overback_private.place_manual_transfer(uuid,text,uuid,text,text,text,text,jsonb,jsonb,uuid) from public,anon,authenticated;
grant execute on function overback_private.place_manual_transfer(uuid,text,uuid,text,text,text,text,jsonb,jsonb,uuid) to authenticated;
create function public.overback_place_manual_transfer(p_id uuid,p_source text,p_area uuid,p_recipient text,p_phone text,p_details text,p_currency text,p_lines jsonb,p_quote jsonb,p_destination uuid)
returns uuid language sql volatile security invoker set search_path='' as $fn$ select overback_private.place_manual_transfer(p_id,p_source,p_area,p_recipient,p_phone,p_details,p_currency,p_lines,p_quote,p_destination) $fn$;
revoke all on function public.overback_place_manual_transfer(uuid,text,uuid,text,text,text,text,jsonb,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.overback_place_manual_transfer(uuid,text,uuid,text,text,text,text,jsonb,jsonb,uuid) to authenticated;

-- Staff may attach evidence only to manual orders they entered. Payment reviewers
-- retain their existing read/review privileges; sales cannot approve transfers.
create function overback_private.manual_receipt_upload_allowed(p_path text)
returns boolean language sql stable security definer set search_path='' as $fn$
 select overback_private.order_manager() and exists(
 select 1 from public.customer_orders o join public.order_transfers t on t.order_id=o.id
 join overback_private.order_events e on e.order_id=o.id and e.reason='staff_manual_order' and e.actor_id=auth.uid()
 where o.customer_id is null and o.source in ('phone','whatsapp') and o.status='pending_confirmation' and t.status='awaiting_proof' and t.proof_due_at>clock_timestamp() and p_path=o.id::text||'/receipt')
$fn$;
revoke all on function overback_private.manual_receipt_upload_allowed(text) from public,anon,authenticated;
grant execute on function overback_private.manual_receipt_upload_allowed(text) to authenticated;
create policy manual_receipt_upload on storage.objects for insert to authenticated with check(
 bucket_id='payment-receipts' and (select overback_private.manual_receipt_upload_allowed(name)));
create function overback_private.manual_receipt_present(p_order uuid)
returns boolean language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.order_manager() or not exists(select 1 from public.customer_orders o join public.order_transfers t on t.order_id=o.id join overback_private.order_events e on e.order_id=o.id and e.reason='staff_manual_order' and e.actor_id=auth.uid() where o.id=p_order and o.customer_id is null and o.source in ('phone','whatsapp')) then raise exception 'manual_order_access_denied' using errcode='42501';end if;
 return exists(select 1 from storage.objects where bucket_id='payment-receipts' and name=p_order::text||'/receipt');
end $fn$;
revoke all on function overback_private.manual_receipt_present(uuid) from public,anon,authenticated;
grant execute on function overback_private.manual_receipt_present(uuid) to authenticated;
create function public.overback_manual_receipt_present(p_order uuid)
returns boolean language sql stable security invoker set search_path='' as $fn$ select overback_private.manual_receipt_present(p_order) $fn$;
revoke all on function public.overback_manual_receipt_present(uuid) from public,anon,authenticated;
grant execute on function public.overback_manual_receipt_present(uuid) to authenticated;
create function overback_private.submit_manual_transfer(p_order uuid,p_reference text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare t public.order_transfers%rowtype;o public.customer_orders%rowtype;ref text:=btrim(p_reference);
begin
 if not overback_private.order_manager() then raise exception 'manual_order_access_denied' using errcode='42501';end if;
 if ref is null or char_length(ref) not between 1 and 120 then raise exception 'invalid_reference' using errcode='22023';end if;
 perform overback_private.require_commercial_accounting();
 select * into o from public.customer_orders where id=p_order and customer_id is null and source in ('phone','whatsapp') and payment_method='manual_transfer' and exists(select 1 from overback_private.order_events e where e.order_id=p_order and e.actor_id=auth.uid() and e.reason='staff_manual_order') for update;
 if not found then raise exception 'manual_order_access_denied' using errcode='42501';end if;
 select * into strict t from public.order_transfers where order_id=o.id for update;
 if t.status in ('submitted','verified') and t.customer_reference=ref then return t.status;end if;
 if o.status<>'pending_confirmation' or t.status<>'awaiting_proof' then raise exception 'invalid_transfer_state' using errcode='22023';end if;
 if not exists(select 1 from storage.objects where bucket_id='payment-receipts' and name=o.id::text||'/receipt') then raise exception 'receipt_missing' using errcode='22023';end if;
 update public.order_transfers set status='submitted',receipt_path=o.id::text||'/receipt',customer_reference=ref,submitted_at=clock_timestamp() where order_id=o.id;
 return 'submitted';
end $fn$;
revoke all on function overback_private.submit_manual_transfer(uuid,text) from public,anon,authenticated;
grant execute on function overback_private.submit_manual_transfer(uuid,text) to authenticated;
create function public.overback_submit_manual_transfer(p_order uuid,p_reference text)
returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.submit_manual_transfer(p_order,p_reference) $fn$;
revoke all on function public.overback_submit_manual_transfer(uuid,text) from public,anon,authenticated;
grant execute on function public.overback_submit_manual_transfer(uuid,text) to authenticated;


-- 12E.6: only list usable linked payment destinations, not private ledger accounts.
create function overback_private.manual_transfer_destinations(p_region uuid,p_currency text)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.order_manager() then raise exception 'manual_order_access_denied' using errcode='42501';end if;
 if not exists(select 1 from public.pricing_regions where id=p_region and active) or not exists(select 1 from public.currencies where code=p_currency and enabled) then raise exception 'currency_unavailable' using errcode='22023';end if;
 return (select coalesce(jsonb_agg(to_jsonb(d) order by d.provider,d.id),'[]'::jsonb) from (
 select d.id,d.kind,d.provider,d.beneficiary,d.account_number,d.currency_code,d.region_id,d.instructions,d.active,d.logo_path
 from public.payment_destinations d join overback_private.finance_destination_links l on l.destination_id=d.id
 join overback_private.finance_subaccounts s on s.id=l.subaccount_id
 where d.active and d.currency_code=p_currency and (d.region_id is null or d.region_id=p_region)
 and s.kind=d.kind and s.currency_code=d.currency_code and overback_private.finance_account_state(s.id)='active'
 order by d.provider,d.id limit 101) d);
end $fn$;
revoke all on function overback_private.manual_transfer_destinations(uuid,text) from public,anon,authenticated;
grant execute on function overback_private.manual_transfer_destinations(uuid,text) to authenticated;
create function public.overback_manual_transfer_destinations(p_region uuid,p_currency text)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.manual_transfer_destinations(p_region,p_currency) $fn$;
revoke all on function public.overback_manual_transfer_destinations(uuid,text) from public,anon,authenticated;
grant execute on function public.overback_manual_transfer_destinations(uuid,text) to authenticated;


-- Private monetary contract for a future discounted checkout. No order creation,
-- redemption, journal, stock or payment writes. No customer RPC exposure.
-- Build from the server base quote and its own promotion calculation, never a client net amount.
create function overback_private.discounted_order_pricing(p_campaign uuid,p_base jsonb,p_code text,p_at timestamptz)
returns jsonb language plpgsql stable security invoker set search_path='' as $fn$
declare p jsonb; factor numeric; rate numeric; pd numeric; dd numeric; py numeric; dy numeric; item jsonb; d jsonb; qty integer; net_display numeric; net_yer numeric; rows jsonb:='[]'; display_total numeric; accounting_total numeric; accounting_delivery numeric;
begin
 p:=overback_private.plan_promotion(p_campaign,p_base,p_code,p_at);
 factor:=(p->>'minor_factor')::numeric;rate:=(p_base->>'yer_per_unit')::numeric;
 pd:=(p_base->>'products_display')::numeric*factor-(p->>'products_discount_display_minor')::numeric;
 dd:=(p_base->>'delivery_display')::numeric*factor-(p->>'delivery_discount_display_minor')::numeric;
 py:=(p_base->>'products_yer')::numeric-(p->>'products_discount_yer')::numeric;
 dy:=(p_base->>'delivery_yer')::numeric-(p->>'delivery_discount_yer')::numeric;
 if py+dy<=0 or pd+dd<=0 then raise exception 'promotion_zero_total_unsupported' using errcode='22023';end if;
 -- Current refund/accounting contracts require a positive monetary value per
 -- merchandise unit. Explicitly reject free units until that lifecycle is supported.
 for item in select value from jsonb_array_elements(p_base->'lines') order by value->>'variant_id' loop
  select value into strict d from jsonb_array_elements(p->'line_discounts') where value->>'variant_id'=item->>'variant_id';
  qty:=(item->>'quantity')::integer;
  net_display:=(item->>'unit_display')::numeric*qty*factor-(d->>'discount_display_minor')::numeric;
  net_yer:=(item->>'unit_yer')::numeric*qty-(d->>'discount_yer')::numeric;
  if net_display<qty or net_yer<qty then raise exception 'promotion_free_unit_unsupported' using errcode='22023';end if;
  rows:=rows||jsonb_build_array(jsonb_build_object(
   'variant_id',item->>'variant_id','quantity',qty,
   'gross_yer',trunc((item->>'unit_yer')::numeric*qty)::text,
   'gross_display_minor',trunc((item->>'unit_display')::numeric*qty*factor)::text,
   'discount_yer',trunc((d->>'discount_yer')::numeric)::text,
   'discount_display_minor',trunc((d->>'discount_display_minor')::numeric)::text,
   'net_yer',trunc(net_yer)::text,'net_display_minor',trunc(net_display)::text));
 end loop;
 if (select sum((v->>'net_display_minor')::numeric) from jsonb_array_elements(rows) v) is distinct from pd
 or (select sum((v->>'net_yer')::numeric) from jsonb_array_elements(rows) v) is distinct from py then raise exception 'promotion_net_mismatch' using errcode='23514';end if;
 display_total:=(pd+dd)/factor;
 -- Match existing delivery journal convention: displayed settlement converted at
 -- frozen FX, with delivery rounded first; catalogue YER is a distinct amount.
 accounting_total:=round(display_total*rate,6);
 accounting_delivery:=round(dd/factor*rate,6);
 if accounting_total<=0 or accounting_total-accounting_delivery<0 or accounting_delivery<0 then raise exception 'promotion_accounting_mismatch' using errcode='23514';end if;
 return jsonb_build_object('version',1,'simulation_only',true,'campaign_id',p_campaign,'currency',p_base->>'currency','minor_factor',factor,'rate_id',p_base->'rate_id','yer_per_unit',p_base->>'yer_per_unit',
 'products_yer',trunc(py)::text,'delivery_yer',trunc(dy)::text,'total_yer',trunc(py+dy)::text,
 'products_display_minor',trunc(pd)::text,'delivery_display_minor',trunc(dd)::text,'total_display_minor',trunc(pd+dd)::text,
 'accounting_total_yer',accounting_total::text,'accounting_products_yer',(accounting_total-accounting_delivery)::text,'accounting_delivery_yer',accounting_delivery::text,'lines',rows);
end $fn$;
revoke all on function overback_private.discounted_order_pricing(uuid,jsonb,text,timestamptz) from public,anon,authenticated;

-- Deterministic cumulative allocation of exact minor units. A line need not have
-- an integral net unit price; every unit gets floor(net/qty) or one minor unit more.
-- Prefix differences conserve the frozen net even across multiple partial slices.
create function overback_private.discounted_line_slice(p_net numeric,p_quantity integer,p_previous integer,p_return integer)
returns numeric language plpgsql immutable security invoker set search_path='' as $fn$
begin
 if p_net is null or p_net not between 1 and 999999999999999999 or p_net<>trunc(p_net)
 or p_quantity is null or p_quantity not between 1 and 99 or p_net<p_quantity
 or p_previous is null or p_previous not between 0 and p_quantity
 or p_return is null or p_return not between 1 and p_quantity-p_previous then raise exception 'invalid_discounted_return_quantity' using errcode='22023';end if;
 return div(p_net*(p_previous+p_return),p_quantity)-div(p_net*p_previous,p_quantity);
end $fn$;
revoke all on function overback_private.discounted_line_slice(numeric,integer,integer,integer) from public,anon,authenticated;

-- Compute a one-return-per-order preview using a trusted frozen pricing snapshot.
-- Current stage 13 supports one return case per order. No actual return or journal.
-- Full merchandise returns may include only the original net delivery charge.
create function overback_private.discounted_refund_pricing(p_snapshot jsonb,p_lines jsonb,p_delivery boolean)
returns jsonb language plpgsql immutable security invoker set search_path='' as $fn$
declare item jsonb;l jsonb;v uuid;seen uuid[]:='{}';qty integer;factor numeric;rate numeric;net_display numeric:=0;net_yer numeric:=0;whole boolean; delivery_minor numeric:=0;delivery_yer numeric:=0;amount numeric;accounted numeric;
begin
 if jsonb_typeof(p_snapshot) is distinct from 'object' or p_snapshot->>'version' is distinct from '1' or p_snapshot->>'simulation_only' is distinct from 'true'
 or jsonb_typeof(p_snapshot->'lines') is distinct from 'array' or jsonb_typeof(p_lines) is distinct from 'array' or p_delivery is null then raise exception 'invalid_discounted_refund' using errcode='22023';end if;
 if jsonb_array_length(p_lines) not between 1 and 30 or octet_length(p_lines::text)>10000 then raise exception 'invalid_discounted_refund' using errcode='22023';end if;
 factor:=(p_snapshot->>'minor_factor')::numeric;rate:=(p_snapshot->>'yer_per_unit')::numeric;
 if factor is null or factor not in (1,100) or rate is null or rate<=0 then raise exception 'invalid_discounted_refund' using errcode='22023';end if;
 whole:=jsonb_array_length(p_lines)=jsonb_array_length(p_snapshot->'lines');
 for item in select value from jsonb_array_elements(p_lines) loop
  if jsonb_typeof(item) is distinct from 'object' or not (item ?& array['variant_id','quantity']) or (select count(*) from jsonb_object_keys(item))<>2 or coalesce(item->>'quantity','') !~ '^[1-9][0-9]?$' then raise exception 'invalid_discounted_refund_line' using errcode='22023';end if;
  v:=(item->>'variant_id')::uuid;qty:=(item->>'quantity')::integer;
  if v is null or v=any(seen) then raise exception 'invalid_discounted_refund_line' using errcode='22023';end if;
  seen:=array_append(seen,v);
  select value into l from jsonb_array_elements(p_snapshot->'lines') where value->>'variant_id'=v::text;
  if not found then raise exception 'invalid_discounted_refund_line' using errcode='22023';end if;
  whole:=whole and qty=(l->>'quantity')::integer;
  net_display:=net_display+overback_private.discounted_line_slice((l->>'net_display_minor')::numeric,(l->>'quantity')::integer,0,qty);
  net_yer:=net_yer+overback_private.discounted_line_slice((l->>'net_yer')::numeric,(l->>'quantity')::integer,0,qty);
 end loop;
 if p_delivery and not whole then raise exception 'partial_delivery_refund_unsupported' using errcode='22023';end if;
 if p_delivery then delivery_minor:=(p_snapshot->>'delivery_display_minor')::numeric;delivery_yer:=(p_snapshot->>'delivery_yer')::numeric;end if;
 amount:=(net_display+delivery_minor)/factor;accounted:=round(amount*rate,6);
 if amount<=0 or accounted<=0 or net_display+delivery_minor>(p_snapshot->>'total_display_minor')::numeric or net_yer+delivery_yer>(p_snapshot->>'total_yer')::numeric or accounted>(p_snapshot->>'accounting_total_yer')::numeric then raise exception 'discounted_refund_exceeds_payment' using errcode='22023';end if;
 -- Full product-only refund may round one micro-YER differently from allocated
 -- product revenue. Fail closed pending explicit rounding policy, never over-refund.
 if not p_delivery and accounted>(p_snapshot->>'accounting_products_yer')::numeric then raise exception 'discounted_refund_rounding_unsupported' using errcode='22023';end if;
 return jsonb_build_object('simulation_only',true,'full_merchandise',whole,'includes_delivery',p_delivery,
 'refund_display_minor',trunc(net_display+delivery_minor)::text,'refund_catalog_yer',trunc(net_yer+delivery_yer)::text,'refund_accounting_yer',accounted::text);
end $fn$;
revoke all on function overback_private.discounted_refund_pricing(jsonb,jsonb,boolean) from public,anon,authenticated;


-- Local qualification candidate. Private atomic stock + coupon capacity reservation.
-- No public coupon reservation RPC and no discounted order conversion until payment,
-- ledger and refund integration is ready. Existing ordinary checkout stays unchanged.
create table overback_private.coupon_checkout_holds(
 hold_id uuid primary key references overback_private.checkout_holds(id) on delete restrict,
 campaign_id uuid not null references public.promotion_campaigns(id) on delete restrict,
 customer_id uuid not null references auth.users(id) on delete restrict,
 code_snapshot text not null,
 campaign_snapshot jsonb not null check(jsonb_typeof(campaign_snapshot)='object'),
 pricing_snapshot jsonb not null check(jsonb_typeof(pricing_snapshot)='object' and pricing_snapshot->>'simulation_only'='true'),
 created_at timestamptz not null,
 expires_at timestamptz not null check(expires_at>created_at)
);
alter table overback_private.coupon_checkout_holds enable row level security;
revoke all on overback_private.coupon_checkout_holds from public,anon,authenticated;
create index coupon_checkout_campaign_idx on overback_private.coupon_checkout_holds(campaign_id,customer_id,expires_at);
create index coupon_checkout_customer_idx on overback_private.coupon_checkout_holds(customer_id);
create function overback_private.coupon_hold_immutable()
returns trigger language plpgsql security invoker set search_path='' as $fn$
begin raise exception 'coupon_hold_immutable' using errcode='23514';end $fn$;
revoke all on function overback_private.coupon_hold_immutable() from public,anon,authenticated;
create trigger coupon_hold_immutable before update or delete on overback_private.coupon_checkout_holds for each row execute function overback_private.coupon_hold_immutable();

-- Fail closed even if an older client calls the ordinary COD/transfer conversion.
-- This must be replaced by a verified net-price conversion contract, not disabled.
create function overback_private.guard_coupon_order_conversion()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if exists(select 1 from overback_private.coupon_checkout_holds where hold_id=new.hold_id) then
  raise exception 'coupon_order_conversion_not_ready' using errcode='22023';
 end if;
 return new;
end $fn$;
revoke all on function overback_private.guard_coupon_order_conversion() from public,anon,authenticated;
create trigger guard_coupon_order_conversion before insert on public.customer_orders for each row execute function overback_private.guard_coupon_order_conversion();

create function overback_private.reserve_coupon_checkout(p_request uuid,p_address uuid,p_currency text,p_lines jsonb,p_base jsonb,p_code text,p_expected_preview jsonb)
returns jsonb language plpgsql volatile security invoker set search_path='' as $fn$
declare actor uuid:=auth.uid(); h overback_private.checkout_holds%rowtype; old overback_private.coupon_checkout_holds%rowtype;
 c public.promotion_campaigns%rowtype; reserved jsonb; plan jsonb; pricing jsonb; at_time timestamptz; until_at timestamptz;
 total_uses bigint; own_uses bigint;
begin
 if not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'promotion_requires_read_committed' using errcode='25000';end if;
 if p_request is null or p_code is null or p_code !~ '^[A-Z0-9][A-Z0-9_-]{2,31}$'
 or jsonb_typeof(p_expected_preview) is distinct from 'object' or octet_length(p_expected_preview::text)>30000 then raise exception 'invalid_coupon_hold' using errcode='22023';end if;
 -- Match integrated checkout: accounting -> customer -> stock/hold -> campaign.
 -- First transaction's isolated pre-accounting fixtures also use the same mutex.
 perform pg_advisory_xact_lock(994116);
 perform pg_advisory_xact_lock(hashtextextended(actor::text,847201));
 select * into h from overback_private.checkout_holds where user_id=actor and request_id=p_request for update;
 if found then
  select * into old from overback_private.coupon_checkout_holds where hold_id=h.id;
  if not found or old.customer_id<>actor or old.code_snapshot is distinct from p_code
  or h.request_lines is distinct from p_lines or h.quote is distinct from p_base
  or h.quote->>'address_id' is distinct from p_address::text or h.quote->>'currency' is distinct from p_currency
  or old.pricing_snapshot->'preview' is distinct from p_expected_preview then raise exception 'coupon_hold_request_conflict' using errcode='22023';end if;
  return jsonb_build_object('hold_id',h.id,'expires_at',old.expires_at,'quote',h.quote,'pricing',old.pricing_snapshot,
   'active',h.released_at is null and h.converted_at is null and h.expires_at>clock_timestamp() and old.expires_at>clock_timestamp());
 end if;
 -- Authoritative existing reserve validates fresh price, address, stock, quantity.
 -- All later errors roll back the entire reservation and its stock allocations.
 reserved:=overback_private.reserve_checkout(p_request,p_address,p_currency,p_lines,p_base);
 select * into strict h from overback_private.checkout_holds where id=(reserved->>'hold_id')::uuid for update;
 select * into c from public.promotion_campaigns where code=p_code and preview_enabled and not archived for update;
 if not found then raise exception 'coupon_unavailable' using errcode='22023';end if;
 at_time:=clock_timestamp();
 if h.expires_at<=at_time or c.starts_at>at_time or c.ends_at<=at_time then raise exception 'coupon_unavailable' using errcode='22023';end if;
 plan:=overback_private.plan_promotion(c.id,h.quote,p_code,at_time);
 if plan is distinct from p_expected_preview then raise exception 'coupon_quote_changed' using errcode='22023';end if;
 pricing:=overback_private.discounted_order_pricing(c.id,h.quote,p_code,at_time)||jsonb_build_object('preview',plan);
 until_at:=least(h.expires_at,c.ends_at);
 -- The campaign row lock serializes every coupon reservation. Converted records
 -- count permanently, even after cancellation or expiry; conversion is blocked
 -- at this stage, but the cap query already fails closed for future conversions.
 select count(*),count(*) filter(where ch.customer_id=actor) into total_uses,own_uses
 from overback_private.coupon_checkout_holds ch join overback_private.checkout_holds held on held.id=ch.hold_id
 where ch.campaign_id=c.id and (held.converted_at is not null or (held.released_at is null and held.expires_at>at_time and ch.expires_at>at_time));
 if (c.max_uses is not null and total_uses>=c.max_uses) or (c.max_per_customer is not null and own_uses>=c.max_per_customer) then raise exception 'coupon_capacity_exhausted' using errcode='22023';end if;
 update overback_private.checkout_holds set expires_at=until_at where id=h.id;
 insert into overback_private.coupon_checkout_holds(hold_id,campaign_id,customer_id,code_snapshot,campaign_snapshot,pricing_snapshot,created_at,expires_at)
 values(h.id,c.id,actor,p_code,to_jsonb(c),pricing,at_time,until_at);
 return jsonb_build_object('hold_id',h.id,'expires_at',until_at,'quote',h.quote,'pricing',pricing,'active',true);
end $fn$;
revoke all on function overback_private.reserve_coupon_checkout(uuid,uuid,text,jsonb,jsonb,text,jsonb) from public,anon,authenticated;


-- Qualification only. Preserve the existing order/ledger/refund contract by
-- representing exact uniform net unit prices. Reject indivisible net lines.
-- No public discounted checkout RPC until customer UX and full tests qualify.
create function overback_private.coupon_net_quote(p_base jsonb,p_pricing jsonb)
returns jsonb language plpgsql immutable security invoker set search_path='' as $fn$
declare factor numeric; line jsonb; price jsonb; qty integer; ny numeric; nd numeric; out_lines jsonb:='[]'; py numeric:=0; pd numeric:=0; dy numeric; dd numeric;
begin
 if p_pricing->>'version' is distinct from '1' or p_pricing->>'simulation_only' is distinct from 'true'
 or p_pricing->>'currency' is distinct from p_base->>'currency'
 or p_pricing->'rate_id' is distinct from p_base->'rate_id'
 or p_pricing->>'yer_per_unit' is distinct from p_base->>'yer_per_unit'
 or jsonb_typeof(p_base->'lines') is distinct from 'array' or jsonb_typeof(p_pricing->'lines') is distinct from 'array' then raise exception 'coupon_pricing_mismatch' using errcode='22023';end if;
 factor:=(p_pricing->>'minor_factor')::numeric;
 if factor is distinct from (case when p_base->>'currency'='YER' then 1 else 100 end)::numeric
 or jsonb_array_length(p_base->'lines')<>jsonb_array_length(p_pricing->'lines') then raise exception 'coupon_pricing_mismatch' using errcode='22023';end if;
 for line in select value from jsonb_array_elements(p_base->'lines') loop
  select value into strict price from jsonb_array_elements(p_pricing->'lines') where value->>'variant_id'=line->>'variant_id';
  qty:=(line->>'quantity')::integer;ny:=(price->>'net_yer')::numeric;nd:=(price->>'net_display_minor')::numeric;
  if qty is distinct from (price->>'quantity')::integer or qty not between 1 and 99
  or ny is null or nd is null or ny<qty or nd<qty or ny>qty*(line->>'unit_yer')::numeric or nd>qty*(line->>'unit_display')::numeric*factor
  or mod(ny,qty)<>0 or mod(nd,qty)<>0 then raise exception 'coupon_unit_rounding_not_supported' using errcode='22023';end if;
  py:=py+ny;pd:=pd+nd;
  out_lines:=out_lines||jsonb_build_array(line||jsonb_build_object('unit_yer',trunc(ny/qty)::text,'unit_display',(round(nd/qty/factor,case when factor=1 then 0 else 2 end))::text));
 end loop;
 dy:=(p_pricing->>'delivery_yer')::numeric;dd:=(p_pricing->>'delivery_display_minor')::numeric;
 if dy is null or dd is null or dy<0 or dd<0 or dy>(p_base->>'delivery_yer')::numeric or dd>(p_base->>'delivery_display')::numeric*factor
 or py is distinct from (p_pricing->>'products_yer')::numeric or pd is distinct from (p_pricing->>'products_display_minor')::numeric
 or py+dy is distinct from (p_pricing->>'total_yer')::numeric or pd+dd is distinct from (p_pricing->>'total_display_minor')::numeric
 or pd+dd<=0 or py+dy<=0 or pd+dd>=(p_base->>'total_display')::numeric*factor then raise exception 'coupon_pricing_mismatch' using errcode='22023';end if;
 return p_base||jsonb_build_object('lines',out_lines,'products_yer',trunc(py)::text,'delivery_yer',trunc(dy)::text,'total_yer',trunc(py+dy)::text,
 'products_display',round(pd/factor,case when factor=1 then 0 else 2 end)::text,'delivery_display',round(dd/factor,case when factor=1 then 0 else 2 end)::text,'total_display',round((pd+dd)/factor,case when factor=1 then 0 else 2 end)::text);
end $fn$;
revoke all on function overback_private.coupon_net_quote(jsonb,jsonb) from public,anon,authenticated;

create table overback_private.coupon_order_redemptions(
 order_id uuid primary key references public.customer_orders(id) on delete restrict,
 hold_id uuid not null unique references overback_private.coupon_checkout_holds(hold_id) on delete restrict,
 campaign_id uuid not null references public.promotion_campaigns(id) on delete restrict,
 customer_id uuid not null references auth.users(id) on delete restrict,
 base_quote jsonb not null,net_quote jsonb not null,pricing_snapshot jsonb not null,campaign_snapshot jsonb not null,
 created_at timestamptz not null default clock_timestamp()
);
alter table overback_private.coupon_order_redemptions enable row level security;
revoke all on overback_private.coupon_order_redemptions from public,anon,authenticated;
create trigger coupon_redemption_immutable before update or delete on overback_private.coupon_order_redemptions for each row execute function overback_private.ledger_immutable();
-- Replace the fail-closed guard with an exact net-only check. Legacy full-price
-- conversion still fails; a no-op discount is explicitly unsupported above.
create or replace function overback_private.guard_coupon_order_conversion()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare c overback_private.coupon_checkout_holds%rowtype; h overback_private.checkout_holds%rowtype; q jsonb;
begin
 select * into c from overback_private.coupon_checkout_holds where hold_id=new.hold_id;
 if not found then return new;end if;
 select * into strict h from overback_private.checkout_holds where id=new.hold_id;
 q:=overback_private.coupon_net_quote(h.quote,c.pricing_snapshot);
 if c.customer_id is distinct from new.customer_id or c.expires_at<=clock_timestamp()
 or h.released_at is not null or h.converted_at is not null or h.expires_at<=clock_timestamp()
 or new.quote is distinct from q or new.total_yer is distinct from (q->>'total_yer')::numeric or new.total_display is distinct from (q->>'total_display')::numeric
 or new.currency_code is distinct from q->>'currency' or new.region_id::text is distinct from q->>'region_id' then raise exception 'coupon_order_conversion_not_ready' using errcode='22023';end if;
 return new;
end $fn$;
create function overback_private.record_coupon_redemption()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 insert into overback_private.coupon_order_redemptions(order_id,hold_id,campaign_id,customer_id,base_quote,net_quote,pricing_snapshot,campaign_snapshot)
 select new.id,c.hold_id,c.campaign_id,c.customer_id,h.quote,new.quote,c.pricing_snapshot,c.campaign_snapshot
 from overback_private.coupon_checkout_holds c join overback_private.checkout_holds h on h.id=c.hold_id where c.hold_id=new.hold_id;
 return new;
end $fn$;
revoke all on function overback_private.record_coupon_redemption() from public,anon,authenticated;
create trigger record_coupon_redemption after insert on public.customer_orders for each row execute function overback_private.record_coupon_redemption();
create function overback_private.assert_coupon_order_complete()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype; h overback_private.checkout_holds%rowtype;
begin
 select * into strict o from public.customer_orders where id=new.order_id;
 select * into strict h from overback_private.checkout_holds where id=new.hold_id;
 if h.converted_at is null or h.user_id is distinct from new.customer_id or o.hold_id is distinct from h.id
 or o.quote is distinct from new.net_quote or h.quote is distinct from new.base_quote
 or exists(select 1 from (select (v->>'variant_id')::uuid variant_id,(v->>'quantity')::integer quantity,(v->>'unit_yer')::numeric unit_yer,(v->>'unit_display')::numeric unit_display from jsonb_array_elements(new.net_quote->'lines') v) q
 full join (select variant_id,quantity,unit_yer,unit_display from public.customer_order_lines where order_id=o.id) l using(variant_id)
 where q.quantity is distinct from l.quantity or q.unit_yer is distinct from l.unit_yer or q.unit_display is distinct from l.unit_display)
 or (o.payment_method='manual_transfer' and not exists(select 1 from public.order_transfers t where t.order_id=o.id and t.expected_amount=o.total_display and t.currency_code=o.currency_code)) then raise exception 'coupon_order_incomplete' using errcode='23514';end if;
 return new;
end $fn$;
revoke all on function overback_private.assert_coupon_order_complete() from public,anon,authenticated;
create constraint trigger coupon_order_complete after insert on overback_private.coupon_order_redemptions deferrable initially deferred for each row execute function overback_private.assert_coupon_order_complete();

create function overback_private.place_coupon_order(p_hold uuid,p_destination uuid)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); h overback_private.checkout_holds%rowtype; existing uuid; order_key uuid;
 addr jsonb; item jsonb; v uuid; product record; destination public.payment_destinations%rowtype; method text; coupon overback_private.coupon_checkout_holds%rowtype; net_quote jsonb;
begin
 if not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'checkout_requires_read_committed' using errcode='25000';end if;
 perform overback_private.require_commercial_accounting();
 perform pg_advisory_xact_lock(994115);
 perform pg_advisory_xact_lock(hashtextextended(actor::text,847201));
 select id into existing from public.customer_orders where hold_id=p_hold and customer_id=actor;
 if found then
  if not exists(select 1 from public.customer_orders o left join public.order_transfers t on t.order_id=o.id where o.id=existing and ((p_destination is null and o.payment_method='cash_on_delivery') or (p_destination is not null and o.payment_method='manual_transfer' and t.destination_id=p_destination))) then raise exception 'order_payment_conflict' using errcode='22023';end if;
  if not exists(select 1 from overback_private.coupon_order_redemptions where order_id=existing and hold_id=p_hold) then raise exception 'coupon_order_conflict' using errcode='22023';end if;
  return existing;
 end if;
 select * into h from overback_private.checkout_holds where id=p_hold and user_id=actor for update;
 if not found or h.released_at is not null or h.converted_at is not null or h.expires_at<=clock_timestamp() then raise exception 'hold_unavailable' using errcode='22023';end if;
 select * into coupon from overback_private.coupon_checkout_holds where hold_id=h.id and customer_id=actor;
 if not found or coupon.expires_at<=clock_timestamp() then raise exception 'coupon_hold_unavailable' using errcode='22023';end if;
 net_quote:=overback_private.coupon_net_quote(h.quote,coupon.pricing_snapshot);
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
 values(actor,h.id,method,h.quote->>'currency',(h.quote->>'region_id')::uuid,net_quote,addr,(net_quote->>'total_yer')::numeric,(net_quote->>'total_display')::numeric) returning id into order_key;
 for item in select value from jsonb_array_elements(net_quote->'lines') loop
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
  values(order_key,destination.id,jsonb_build_object('kind',destination.kind,'provider',destination.provider,'beneficiary',destination.beneficiary,'account_number',destination.account_number,'instructions',destination.instructions,'currency_code',destination.currency_code,'logo_path',destination.logo_path),h.quote->>'currency',(net_quote->>'total_display')::numeric,clock_timestamp()+interval '24 hours');
 end if;
 insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(order_key,actor,null,'pending_confirmation',case when p_destination is null then 'customer_coupon_cod_order' else 'customer_coupon_transfer_order' end);
 return order_key;
end $fn$;
revoke all on function overback_private.place_coupon_order(uuid,uuid) from public,anon,authenticated;


-- Candidate: explicit live approval, independent of preview approval.
-- Existing accounting cutover and all stock/payment/return guards remain authoritative.
create table overback_private.coupon_live_approvals(
 campaign_id uuid primary key references public.promotion_campaigns(id) on delete restrict,
 campaign_snapshot jsonb not null,approved_by uuid not null references auth.users(id),approved_at timestamptz not null
);
alter table overback_private.coupon_live_approvals enable row level security;
revoke all on overback_private.coupon_live_approvals from public,anon,authenticated;
create function overback_private.coupon_live_active(p_campaign uuid)
returns boolean language sql stable security invoker set search_path='' as $fn$
 select exists(select 1 from overback_private.coupon_live_approvals a join public.promotion_campaigns c on c.id=a.campaign_id where c.id=p_campaign and c.preview_enabled and not c.archived and a.campaign_snapshot=to_jsonb(c))
$fn$;
revoke all on function overback_private.coupon_live_active(uuid) from public,anon,authenticated;
create function overback_private.set_coupon_live(p_campaign uuid,p_enabled boolean,p_expected jsonb)
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
declare c public.promotion_campaigns%rowtype;
begin
 if not overback_private.catalog_manager() then raise exception 'promotion_access_denied' using errcode='42501';end if;
 if p_enabled is null or p_campaign is null or jsonb_typeof(p_expected) is distinct from 'object' or octet_length(p_expected::text)>10000 then raise exception 'invalid_campaign' using errcode='22023';end if;
 if p_enabled then perform overback_private.require_commercial_accounting();end if;
 select * into c from public.promotion_campaigns where id=p_campaign for update;
 if not found or to_jsonb(c) is distinct from p_expected then raise exception 'campaign_changed' using errcode='40001';end if;
 if p_enabled then
  if c.archived or not c.preview_enabled or c.code is null or c.ends_at<=clock_timestamp() then raise exception 'campaign_unavailable' using errcode='22023';end if;
  insert into overback_private.coupon_live_approvals(campaign_id,campaign_snapshot,approved_by,approved_at) values(c.id,to_jsonb(c),auth.uid(),clock_timestamp())
  on conflict(campaign_id) do update set campaign_snapshot=excluded.campaign_snapshot,approved_by=excluded.approved_by,approved_at=excluded.approved_at;
 else delete from overback_private.coupon_live_approvals where campaign_id=c.id;
 end if;
 return p_enabled;
end $fn$;
create function overback_private.coupon_live_ids(p_ids uuid[])
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.catalog_manager() then raise exception 'promotion_access_denied' using errcode='42501';end if;
 if p_ids is null or cardinality(p_ids)>31 or array_position(p_ids,null) is not null then raise exception 'invalid_campaign' using errcode='22023';end if;
 return coalesce((select jsonb_agg(c.id order by c.id) from public.promotion_campaigns c where c.id=any(p_ids) and overback_private.coupon_live_active(c.id)),'[]'::jsonb);
end $fn$;
-- Customer quote is only offered if the exact current approved campaign has a
-- representable positive net unit price; unsupported rounding never creates a hold.
create function overback_private.live_coupon_quote(p_user uuid,p_address uuid,p_currency text,p_lines jsonb,p_code text)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare r jsonb;p jsonb;c uuid;q jsonb;at_time timestamptz:=statement_timestamp();
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 if not overback_private.customer_checkout_ready() then raise exception 'checkout_unavailable' using errcode='22023';end if;
 r:=overback_private.checkout_coupon_preview(p_address,p_currency,p_lines,p_code);
 c:=(r->'preview'->>'campaign_id')::uuid;
 if not overback_private.coupon_live_active(c) then raise exception 'coupon_unavailable' using errcode='22023';end if;
 p:=overback_private.discounted_order_pricing(c,r->'base_quote',p_code,at_time);
 q:=overback_private.coupon_net_quote(r->'base_quote',p);
 return r||jsonb_build_object('net_quote',q);
end $fn$;
create function overback_private.live_coupon_hold_view(p_hold uuid)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select jsonb_build_object('hold_id',h.id,'expires_at',h.expires_at,'quote',case when c.hold_id is null then h.quote else overback_private.coupon_net_quote(h.quote,c.pricing_snapshot) end,
 'active',h.released_at is null and h.converted_at is null and h.expires_at>statement_timestamp(),
 'coupon',case when c.hold_id is null then null else jsonb_build_object('code',c.code_snapshot,'base_quote',h.quote) end)
 from overback_private.checkout_holds h left join overback_private.coupon_checkout_holds c on c.hold_id=h.id where h.id=p_hold
$fn$;
revoke all on function overback_private.live_coupon_hold_view(uuid) from public,anon,authenticated;
create function overback_private.reserve_live_coupon(p_user uuid,p_request uuid,p_address uuid,p_currency text,p_lines jsonb,p_base jsonb,p_code text,p_preview jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $fn$
declare r jsonb; h uuid;c uuid;prior uuid;
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 perform overback_private.require_commercial_accounting();
 perform pg_advisory_xact_lock(994116);
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,847201));
 select id into prior from overback_private.checkout_holds where user_id=p_user and request_id=p_request;
 r:=overback_private.reserve_coupon_checkout(p_request,p_address,p_currency,p_lines,p_base,p_code,p_preview);
 h:=(r->>'hold_id')::uuid;
 select campaign_id into strict c from overback_private.coupon_checkout_holds where hold_id=h;
 -- reserve_coupon_checkout holds campaign lock for new reservations.
 -- Existing exact retry may recover a hold after staff stops new reservations.
 if prior is null and not overback_private.coupon_live_active(c) then raise exception 'coupon_unavailable' using errcode='22023';end if;
 return overback_private.live_coupon_hold_view(h);
end $fn$;
create function overback_private.active_checkout_v2(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare h uuid;
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 select id into h from overback_private.checkout_holds where user_id=p_user and released_at is null and converted_at is null and expires_at>statement_timestamp() order by created_at desc limit 1;
 return overback_private.live_coupon_hold_view(h);
end $fn$;
create function overback_private.place_live_coupon_order(p_user uuid,p_hold uuid,p_destination uuid,p_expected_net jsonb)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare v jsonb;
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 if not exists(select 1 from overback_private.coupon_checkout_holds where hold_id=p_hold and customer_id=p_user) then raise exception 'coupon_hold_unavailable' using errcode='42501';end if;
 v:=overback_private.live_coupon_hold_view(p_hold);
 if v->'quote' is distinct from p_expected_net then raise exception 'coupon_quote_changed' using errcode='22023';end if;
 return overback_private.place_coupon_order(p_hold,p_destination);
end $fn$;
create function public.overback_set_coupon_live(p_campaign uuid,p_enabled boolean,p_expected jsonb) returns boolean language sql volatile security invoker set search_path='' as $fn$ select overback_private.set_coupon_live(p_campaign,p_enabled,p_expected) $fn$;
create function public.overback_coupon_live_ids(p_ids uuid[]) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.coupon_live_ids(p_ids) $fn$;
create function public.overback_live_coupon_quote(p_user uuid,p_address uuid,p_currency text,p_lines jsonb,p_code text) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.live_coupon_quote(p_user,p_address,p_currency,p_lines,p_code) $fn$;
create function public.overback_reserve_live_coupon(p_user uuid,p_request uuid,p_address uuid,p_currency text,p_lines jsonb,p_base jsonb,p_code text,p_preview jsonb) returns jsonb language sql volatile security invoker set search_path='' as $fn$ select overback_private.reserve_live_coupon(p_user,p_request,p_address,p_currency,p_lines,p_base,p_code,p_preview) $fn$;
create function public.overback_active_checkout_v2(p_user uuid) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.active_checkout_v2(p_user) $fn$;
create function public.overback_place_live_coupon_order(p_user uuid,p_hold uuid,p_destination uuid,p_expected_net jsonb) returns uuid language sql volatile security invoker set search_path='' as $fn$ select overback_private.place_live_coupon_order(p_user,p_hold,p_destination,p_expected_net) $fn$;
revoke all on function overback_private.set_coupon_live(uuid,boolean,jsonb),overback_private.coupon_live_ids(uuid[]),overback_private.live_coupon_quote(uuid,uuid,text,jsonb,text),overback_private.reserve_live_coupon(uuid,uuid,uuid,text,jsonb,jsonb,text,jsonb),overback_private.active_checkout_v2(uuid),overback_private.place_live_coupon_order(uuid,uuid,uuid,jsonb),public.overback_set_coupon_live(uuid,boolean,jsonb),public.overback_coupon_live_ids(uuid[]),public.overback_live_coupon_quote(uuid,uuid,text,jsonb,text),public.overback_reserve_live_coupon(uuid,uuid,uuid,text,jsonb,jsonb,text,jsonb),public.overback_active_checkout_v2(uuid),public.overback_place_live_coupon_order(uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function overback_private.set_coupon_live(uuid,boolean,jsonb),overback_private.coupon_live_ids(uuid[]),overback_private.live_coupon_quote(uuid,uuid,text,jsonb,text),overback_private.reserve_live_coupon(uuid,uuid,uuid,text,jsonb,jsonb,text,jsonb),overback_private.active_checkout_v2(uuid),overback_private.place_live_coupon_order(uuid,uuid,uuid,jsonb),public.overback_set_coupon_live(uuid,boolean,jsonb),public.overback_coupon_live_ids(uuid[]),public.overback_live_coupon_quote(uuid,uuid,text,jsonb,text),public.overback_reserve_live_coupon(uuid,uuid,uuid,text,jsonb,jsonb,text,jsonb),public.overback_active_checkout_v2(uuid),public.overback_place_live_coupon_order(uuid,uuid,uuid,jsonb) to authenticated;


-- Stage 14I proposal: non-monetary referral attribution, never wallet/points/cashback.
-- No automatic discount, payout, or change to an order or ledger.
create table overback_private.referral_codes(
 user_id uuid primary key references auth.users(id) on delete cascade,
 code text not null unique check(code ~ '^[A-F0-9]{32}$'),
 created_at timestamptz not null default now()
);
create table overback_private.referral_claims(
 referred_id uuid primary key references auth.users(id) on delete cascade,
 referrer_id uuid not null references overback_private.referral_codes(user_id) on delete cascade,
 created_at timestamptz not null default now(),
 check(referred_id<>referrer_id)
);
create index referral_claims_referrer on overback_private.referral_claims(referrer_id);
alter table overback_private.referral_codes enable row level security;
alter table overback_private.referral_claims enable row level security;
revoke all on overback_private.referral_codes,overback_private.referral_claims from public,anon,authenticated;

create function overback_private.customer_referral(p_actor uuid,p_action text,p_code text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); inviter uuid; prior uuid; normalized text; own_code text; eligible boolean;
begin
 if p_actor is distinct from actor or not overback_private.checkout_customer() then
  raise exception 'referral_access_denied' using errcode='42501';
 end if;
 if p_action is null or p_action not in ('state','create','claim') then
  raise exception 'invalid_referral_action' using errcode='22023';
 end if;
 if p_action<>'state' then
  -- Same per-customer lock used by normal and coupon order conversion.
  perform pg_advisory_xact_lock(hashtextextended(actor::text,847201));
 end if;
 if p_action='create' then
  insert into overback_private.referral_codes(user_id,code)
  values(actor,upper(replace(gen_random_uuid()::text,'-',''))) on conflict(user_id) do nothing;
 elsif p_action='claim' then
  if p_code is null or char_length(p_code)>64 then raise exception 'referral_code_unavailable' using errcode='22023';end if;
  normalized:=upper(btrim(p_code));
  if normalized !~ '^[A-F0-9]{32}$' then raise exception 'referral_code_unavailable' using errcode='22023';end if;
  select user_id into inviter from overback_private.referral_codes where code=normalized;
  if inviter is null or inviter=actor then raise exception 'referral_code_unavailable' using errcode='22023';end if;
  select referrer_id into prior from overback_private.referral_claims where referred_id=actor;
  if prior is not null then
   if prior<>inviter then raise exception 'referral_already_claimed' using errcode='22023';end if;
  else
   if exists(select 1 from public.customer_orders where customer_id=actor) then
    raise exception 'referral_first_order_required' using errcode='22023';
   end if;
   insert into overback_private.referral_claims(referred_id,referrer_id) values(actor,inviter);
  end if;
 end if;
 select code into own_code from overback_private.referral_codes where user_id=actor;
 select exists(select 1 from overback_private.referral_claims where referred_id=actor) into eligible;
 return jsonb_build_object(
  'code',own_code,'referred',eligible,
  'can_claim',not eligible and not exists(select 1 from public.customer_orders where customer_id=actor),
  'invited_count',(select count(*) from overback_private.referral_claims where referrer_id=actor),
  'delivered_count',(select count(*) from overback_private.referral_claims r where r.referrer_id=actor
    and exists(select 1 from public.customer_orders o where o.customer_id=r.referred_id and o.status='delivered'))
 );
end $fn$;
revoke all on function overback_private.customer_referral(uuid,text,text) from public,anon,authenticated;
grant execute on function overback_private.customer_referral(uuid,text,text) to authenticated;
create function public.overback_customer_referral(p_actor uuid,p_action text,p_code text default null)
returns jsonb language sql security invoker set search_path='' as $fn$
 select overback_private.customer_referral(p_actor,p_action,p_code)
$fn$;
revoke all on function public.overback_customer_referral(uuid,text,text) from public,anon,authenticated;
grant execute on function public.overback_customer_referral(uuid,text,text) to authenticated;

-- Aggregate only. No referrer/referred identity, contact or order details.
create function overback_private.referral_summary()
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.catalog_manager() then raise exception 'referral_access_denied' using errcode='42501';end if;
 return jsonb_build_object(
  'codes',(select count(*) from overback_private.referral_codes),
  'claims',(select count(*) from overback_private.referral_claims),
  'delivered_customers',(select count(*) from overback_private.referral_claims r
   where exists(select 1 from public.customer_orders o where o.customer_id=r.referred_id and o.status='delivered'))
 );
end $fn$;
revoke all on function overback_private.referral_summary() from public,anon,authenticated;
grant execute on function overback_private.referral_summary() to authenticated;
create function public.overback_referral_summary()
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select overback_private.referral_summary()
$fn$;
revoke all on function public.overback_referral_summary() from public,anon,authenticated;
grant execute on function public.overback_referral_summary() to authenticated;
