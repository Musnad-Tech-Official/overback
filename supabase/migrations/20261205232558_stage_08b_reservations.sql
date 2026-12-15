-- Stage 08b candidate. Holds are not orders, payments, physical stock movements or accounting entries.
-- Apply only after isolated PostgreSQL checks and concurrent integration tests.
create table overback_private.checkout_holds(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete restrict,
 request_id uuid not null,
 quote jsonb not null,
 request_lines jsonb not null,
 created_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null,
 released_at timestamptz,
 unique(user_id,request_id),
 check(expires_at>created_at)
);
create index checkout_holds_user on overback_private.checkout_holds(user_id,expires_at) where released_at is null;
create table overback_private.checkout_allocations(
 hold_id uuid not null references overback_private.checkout_holds(id) on delete restrict,
 lot_id uuid not null references public.inventory_lots(id) on delete restrict,
 quantity integer not null check(quantity between 1 and 99),
 primary key(hold_id,lot_id)
);
create index checkout_allocations_lot on overback_private.checkout_allocations(lot_id,hold_id);
alter table overback_private.checkout_holds enable row level security;
alter table overback_private.checkout_allocations enable row level security;
revoke all on overback_private.checkout_holds,overback_private.checkout_allocations from public,anon,authenticated;
-- This helper is internal; never expose allocations or other customers' data.
create function overback_private.held_quantity(p_lot uuid)
returns bigint language sql stable security invoker set search_path='' as $fn$
 select coalesce(sum(a.quantity),0)::bigint from overback_private.checkout_allocations a
 join overback_private.checkout_holds h on h.id=a.hold_id
 where a.lot_id=p_lot and h.released_at is null and h.expires_at>statement_timestamp()
$fn$;
revoke all on function overback_private.held_quantity(uuid) from public,anon,authenticated;
-- Existing inventory RPC already locks the balance row before updating a lot.
-- This guard preserves reservations when stocktake or damage changes physical quantities.
create function overback_private.guard_held_lot()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if new.quantity<old.quantity and new.quantity<overback_private.held_quantity(old.id) then
  raise exception 'stock_reserved' using errcode='22023';
 end if;
 return new;
end $fn$;
revoke all on function overback_private.guard_held_lot() from public,anon,authenticated;
create trigger protect_reserved_lot before update of quantity on public.inventory_lots
for each row execute function overback_private.guard_held_lot();
-- Preserve existing grants and published view; only the availability calculation changes.
create or replace function overback_private.catalog_in_stock(p_variant uuid)
returns boolean language sql stable security definer set search_path='' as $fn$
 select exists(select 1 from public.catalog_variants v join public.catalog_products p on p.id=v.product_id
 join public.catalog_categories c on c.id=p.category_id
 join public.inventory_lots l on l.variant_id=v.id
 where v.id=p_variant and v.active and p.active and c.active and l.quantity>overback_private.held_quantity(l.id)
 and (l.expires_on is null or l.expires_on >= (statement_timestamp() at time zone 'Asia/Aden')::date))
$fn$;

create or replace function overback_private.checkout_quote(p_address uuid,p_currency text,p_lines jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare area public.delivery_areas%rowtype; item jsonb; v uuid; qty integer; offer record;
 rate numeric:=1; rate_key uuid; base numeric:=0; display numeric:=0; delivery numeric; available bigint;
 seen uuid[]:='{}'; snapshots jsonb:='[]';
begin
 if not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 if p_currency is null or p_currency not in ('YER','SAR','USD') or jsonb_typeof(p_lines) is distinct from 'array' then raise exception 'invalid_quote' using errcode='22023';end if;
 if jsonb_array_length(p_lines) not between 1 and 30 or octet_length(p_lines::text)>10000 then raise exception 'invalid_quote' using errcode='22023';end if;
 select a.* into area from public.customer_addresses d join public.delivery_areas a on a.id=d.area_id join public.pricing_regions r on r.id=a.region_id
 where d.id=p_address and d.user_id=auth.uid() and d.active and a.active and r.active;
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
 return jsonb_build_object('region_id',area.region_id,'address_id',p_address,'currency',p_currency,'rate_id',rate_key,'yer_per_unit',rate::text,'lines',snapshots,
 'products_yer',base::text,'delivery_yer',area.fee_yer::text,'total_yer',(base+area.fee_yer)::text,
 'products_display',display::text,'delivery_display',delivery::text,'total_display',(display+delivery)::text,'reserved',false);
end $fn$;


-- Customer-scoped idempotency and deterministic balance locks serialize competing holds
-- with the existing inventory mutation RPC. A single hold per customer prevents hoarding.
-- A hold may expire sooner than 15 minutes at the Yemen date boundary.
create function overback_private.reserve_checkout(p_request_id uuid,p_address uuid,p_currency text,p_lines jsonb,p_expected_quote jsonb)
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
   'active',prior.released_at is null and prior.expires_at>clock_timestamp());
 end if;
 if exists(select 1 from overback_private.checkout_holds where user_id=actor and released_at is null and expires_at>clock_timestamp())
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
revoke all on function overback_private.reserve_checkout(uuid,uuid,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function overback_private.reserve_checkout(uuid,uuid,text,jsonb,jsonb) to authenticated;
create function public.overback_reserve_checkout(p_request_id uuid,p_address uuid,p_currency text,p_lines jsonb,p_expected_quote jsonb)
returns jsonb language sql volatile security invoker set search_path='' as $fn$
 select overback_private.reserve_checkout(p_request_id,p_address,p_currency,p_lines,p_expected_quote)
$fn$;
revoke all on function public.overback_reserve_checkout(uuid,uuid,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.overback_reserve_checkout(uuid,uuid,text,jsonb,jsonb) to authenticated;
create function overback_private.release_checkout(p_hold uuid)
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
declare actor uuid:=auth.uid();
begin
 if not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,847201));
 update overback_private.checkout_holds set released_at=coalesce(released_at,clock_timestamp()) where id=p_hold and user_id=actor;
 return found;
end $fn$;
revoke all on function overback_private.release_checkout(uuid) from public,anon,authenticated;
grant execute on function overback_private.release_checkout(uuid) to authenticated;
create function public.overback_release_checkout(p_hold uuid)
returns boolean language sql volatile security invoker set search_path='' as $fn$
 select overback_private.release_checkout(p_hold)
$fn$;
revoke all on function public.overback_release_checkout(uuid) from public,anon,authenticated;
grant execute on function public.overback_release_checkout(uuid) to authenticated;

-- Recover a reservation after a lost response or app restart; never return other users' holds.
create function overback_private.active_checkout()
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare h overback_private.checkout_holds%rowtype;
begin
 if not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 select * into h from overback_private.checkout_holds where user_id=auth.uid() and released_at is null and expires_at>statement_timestamp() order by created_at desc limit 1;
 if not found then return null;end if;
 return jsonb_build_object('hold_id',h.id,'expires_at',h.expires_at,'quote',h.quote,'active',true);
end $fn$;
revoke all on function overback_private.active_checkout() from public,anon,authenticated;
grant execute on function overback_private.active_checkout() to authenticated;
create function public.overback_active_checkout()
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select overback_private.active_checkout()
$fn$;
revoke all on function public.overback_active_checkout() from public,anon,authenticated;
grant execute on function public.overback_active_checkout() to authenticated;
