-- Stage 08c candidate: cash-on-delivery order conversion, not yet enabled in UI.
-- Manual transfer requires private receipt storage and payment review; fulfillment/accounting are subsequent.
alter table overback_private.checkout_holds add column converted_at timestamptz;
create table public.customer_orders(
 id uuid primary key default gen_random_uuid(),
 customer_id uuid not null references auth.users(id) on delete restrict,
 hold_id uuid not null unique references overback_private.checkout_holds(id) on delete restrict,
 status text not null default 'pending_confirmation' check(status in ('pending_confirmation','confirmed','cancelled')),
 payment_method text not null check(payment_method='cash_on_delivery'),
 currency_code text not null references public.currencies(code),
 region_id uuid not null references public.pricing_regions(id),
 quote jsonb not null,
 address_snapshot jsonb not null,
 total_yer numeric(18,0) not null check(total_yer>0),
 total_display numeric(26,2) not null check(total_display>0),
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp()
);
create index customer_orders_owner_created on public.customer_orders(customer_id,created_at desc,id);
create index customer_orders_status_created on public.customer_orders(status,created_at desc,id);
create table public.customer_order_lines(
 order_id uuid not null references public.customer_orders(id) on delete restrict,
 variant_id uuid not null references public.catalog_variants(id) on delete restrict,
 product_name text not null,
 variant_name text not null,
 sku text not null,
 quantity integer not null check(quantity between 1 and 99),
 unit_yer numeric(12,0) not null check(unit_yer>0),
 unit_display numeric(26,2) not null check(unit_display>0),
 primary key(order_id,variant_id)
);
create table overback_private.order_events(
 id bigint generated always as identity primary key,
 order_id uuid not null references public.customer_orders(id) on delete restrict,
 actor_id uuid not null,
 previous_status text,
 new_status text not null,
 reason text not null,
 created_at timestamptz not null default clock_timestamp()
);
alter table public.customer_orders enable row level security;
alter table public.customer_order_lines enable row level security;
alter table overback_private.order_events enable row level security;
revoke all on public.customer_orders,public.customer_order_lines,overback_private.order_events from public,anon,authenticated;
revoke all on sequence overback_private.order_events_id_seq from public,anon,authenticated;
grant select on public.customer_orders,public.customer_order_lines to authenticated;
create function overback_private.order_manager()
returns boolean language sql stable security definer set search_path='' as $fn$
 select overback_private.checkout_customer() and exists(select 1 from public.staff_memberships m where m.user_id=auth.uid() and m.active and m.role in ('owner','admin','sales'))
$fn$;
revoke all on function overback_private.order_manager() from public,anon,authenticated;
grant execute on function overback_private.order_manager() to authenticated;
create policy orders_own_read on public.customer_orders for select to authenticated using(customer_id=(select auth.uid()) and (select overback_private.checkout_customer()));
create policy orders_staff_read on public.customer_orders for select to authenticated using((select overback_private.order_manager()));
create policy order_lines_read on public.customer_order_lines for select to authenticated using(exists(select 1 from public.customer_orders o where o.id=order_id));
-- Retain committed order allocations after the short checkout hold expires.
create or replace function overback_private.held_quantity(p_lot uuid)
returns bigint language sql stable security invoker set search_path='' as $fn$
 select coalesce(sum(a.quantity),0)::bigint from overback_private.checkout_allocations a
 join overback_private.checkout_holds h on h.id=a.hold_id
 where a.lot_id=p_lot and h.released_at is null and (h.converted_at is not null or h.expires_at>statement_timestamp())
$fn$;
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
create or replace function overback_private.release_checkout(p_hold uuid)
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
declare actor uuid:=auth.uid();
begin
 if not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,847201));
 update overback_private.checkout_holds set released_at=coalesce(released_at,clock_timestamp()) where id=p_hold and user_id=actor and converted_at is null;
 return found;
end $fn$;
create or replace function overback_private.active_checkout()
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare h overback_private.checkout_holds%rowtype;
begin
 if not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 select * into h from overback_private.checkout_holds where user_id=auth.uid() and released_at is null and converted_at is null and expires_at>statement_timestamp() order by created_at desc limit 1;
 if not found then return null;end if;
 return jsonb_build_object('hold_id',h.id,'expires_at',h.expires_at,'quote',h.quote,'active',true);
end $fn$;
create function overback_private.place_cod_order(p_hold uuid)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); h overback_private.checkout_holds%rowtype; existing uuid; order_key uuid;
 addr jsonb; item jsonb; v uuid; product record;
begin
 if not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'checkout_requires_read_committed' using errcode='25000';end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,847201));
 select id into existing from public.customer_orders where hold_id=p_hold and customer_id=actor;
 if found then return existing;end if;
 select * into h from overback_private.checkout_holds where id=p_hold and user_id=actor for update;
 if not found or h.released_at is not null or h.converted_at is not null or h.expires_at<=clock_timestamp() then raise exception 'hold_unavailable' using errcode='22023';end if;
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
 values(actor,h.id,'cash_on_delivery',h.quote->>'currency',(h.quote->>'region_id')::uuid,h.quote,addr,(h.quote->>'total_yer')::numeric,(h.quote->>'total_display')::numeric) returning id into order_key;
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
 insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(order_key,actor,null,'pending_confirmation','customer_cod_order');
 return order_key;
end $fn$;
revoke all on function overback_private.place_cod_order(uuid) from public,anon,authenticated;
grant execute on function overback_private.place_cod_order(uuid) to authenticated;
create function public.overback_place_cod_order(p_hold uuid)
returns uuid language sql volatile security invoker set search_path='' as $fn$
 select overback_private.place_cod_order(p_hold)
$fn$;
revoke all on function public.overback_place_cod_order(uuid) from public,anon,authenticated;
grant execute on function public.overback_place_cod_order(uuid) to authenticated;
-- Customer may cancel a pending order; verified sales/admin/owner may confirm or cancel.
-- No dispatch, delivery or collection transitions until fulfillment is implemented.
create function overback_private.change_order(p_order uuid,p_action text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); staff boolean; o public.customer_orders%rowtype; next_status text;
begin
 if not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 staff:=overback_private.order_manager();
 if p_action is null or p_action not in ('confirm','cancel') then raise exception 'invalid_order_action' using errcode='22023';end if;
 select * into o from public.customer_orders where id=p_order and (customer_id=actor or staff) for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 if p_action='confirm' then
  if not staff then raise exception 'order_access_denied' using errcode='42501';end if;
  if o.status='confirmed' then return o.status;end if;
  if o.status<>'pending_confirmation' then raise exception 'invalid_order_state' using errcode='22023';end if;
  next_status:='confirmed';
 else
  if o.status='cancelled' then return o.status;end if;
  if o.status<>'pending_confirmation' and not (staff and o.status='confirmed') then raise exception 'invalid_order_state' using errcode='22023';end if;
  next_status:='cancelled';
  update overback_private.checkout_holds set released_at=coalesce(released_at,clock_timestamp()) where id=o.hold_id;
 end if;
 update public.customer_orders set status=next_status,updated_at=clock_timestamp() where id=o.id;
 insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(o.id,actor,o.status,next_status,p_action);
 return next_status;
end $fn$;
revoke all on function overback_private.change_order(uuid,text) from public,anon,authenticated;
grant execute on function overback_private.change_order(uuid,text) to authenticated;
create function public.overback_change_order(p_order uuid,p_action text)
returns text language sql volatile security invoker set search_path='' as $fn$
 select overback_private.change_order(p_order,p_action)
$fn$;
revoke all on function public.overback_change_order(uuid,text) from public,anon,authenticated;
grant execute on function public.overback_change_order(uuid,text) to authenticated;
