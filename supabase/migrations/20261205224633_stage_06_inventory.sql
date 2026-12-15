-- Stage 06 inventory / supplier / purchase receipt candidate.
-- One physical inventory; purchase receipt posts physical quantities and acquisition
-- cost atomically. Financial supplier accounts and double-entry posting are later.
create function overback_private.inventory_manager()
returns boolean language sql stable security definer set search_path='' as $fn$
 select auth.uid() is not null and coalesce(auth.jwt()->>'is_anonymous','false')='false'
 and exists(select 1 from public.staff_memberships m join auth.users u on u.id=m.user_id
 join auth.sessions s on s.user_id=u.id where m.user_id=auth.uid() and m.active
 and m.role in ('owner','admin','inventory') and s.id::text=auth.jwt()->>'session_id'
 and (s.not_after is null or s.not_after>now()) and u.email_confirmed_at is not null
 and not u.is_anonymous and (u.banned_until is null or u.banned_until<=now()));
$fn$;
revoke all on function overback_private.inventory_manager() from public,anon,authenticated;
grant execute on function overback_private.inventory_manager() to authenticated;

create table public.inventory_suppliers(
 id uuid primary key default gen_random_uuid(),
 name_ar text not null check(char_length(btrim(name_ar)) between 1 and 160),
 phone text check(phone is null or char_length(phone)<=40),
 notes text not null default '' check(char_length(notes)<=2000),
 active boolean not null default true,
 created_at timestamptz not null default now()
);
create unique index inventory_supplier_name_unique on public.inventory_suppliers(lower(btrim(name_ar)));
create table public.inventory_balances(
 variant_id uuid primary key references public.catalog_variants(id) on delete restrict,
 quantity bigint not null default 0 check(quantity between 0 and 1000000000),
 stock_value_yer numeric(26,6) not null default 0 check(stock_value_yer>=0),
 updated_at timestamptz not null default now(),
 check(quantity<>0 or stock_value_yer=0)
);
create table public.purchase_receipts(
 id uuid primary key default gen_random_uuid(),
 supplier_id uuid not null references public.inventory_suppliers(id) on delete restrict,
 supplier_reference text not null check(char_length(btrim(supplier_reference)) between 1 and 120),
 received_at timestamptz not null default now(),
 received_by uuid not null,
 request_id uuid not null unique,
 total_yer numeric(26,6) not null check(total_yer>0),
 unique(supplier_id,supplier_reference)
);
create table public.inventory_lots(
 id uuid primary key default gen_random_uuid(),
 variant_id uuid not null references public.catalog_variants(id) on delete restrict,
 receipt_id uuid not null references public.purchase_receipts(id) on delete restrict,
 lot_code text not null check(char_length(btrim(lot_code)) between 1 and 100),
 expires_on date,
 received_at timestamptz not null default now(),
 received_quantity integer not null check(received_quantity between 1 and 1000000),
 quantity bigint not null check(quantity between 0 and 1000000000),
 acquisition_unit_cost_yer numeric(16,4) not null check(acquisition_unit_cost_yer>0),
 unique(receipt_id,variant_id,lot_code)
);
create index inventory_lots_fefo on public.inventory_lots(variant_id,expires_on,received_at,id) where quantity>0;
create index inventory_lots_receipt on public.inventory_lots(receipt_id);
create index purchase_receipts_supplier on public.purchase_receipts(supplier_id,received_at desc);
create table public.inventory_movements(
 id bigint generated always as identity primary key,
 variant_id uuid not null references public.catalog_variants(id) on delete restrict,
 lot_id uuid not null references public.inventory_lots(id) on delete restrict,
 receipt_id uuid references public.purchase_receipts(id) on delete restrict,
 kind text not null check(kind in ('receipt','stocktake','damage')),
 quantity_delta bigint not null check(quantity_delta<>0),
 value_delta_yer numeric(26,6) not null,
 reason text not null check(char_length(btrim(reason)) between 1 and 500),
 actor_id uuid not null,
 created_at timestamptz not null default now(),
 request_id uuid not null,
 unique(request_id,lot_id)
);
create index inventory_movements_variant on public.inventory_movements(variant_id,id desc);
create index inventory_movements_lot on public.inventory_movements(lot_id,id desc);
create table overback_private.inventory_requests(
 request_id uuid primary key, actor_id uuid not null, operation text not null,
 payload jsonb not null, result jsonb
);
alter table overback_private.inventory_requests enable row level security;
revoke all on overback_private.inventory_requests from public,anon,authenticated;
do $policy$ declare t text;begin
 foreach t in array array['inventory_suppliers','inventory_balances','purchase_receipts','inventory_lots','inventory_movements'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy inventory_staff_read on public.%I for select to authenticated using ((select overback_private.inventory_manager()))',t);
 end loop;
end $policy$;
revoke all on sequence public.inventory_movements_id_seq from public,anon,authenticated;
grant insert(name_ar,phone,notes,active),update(name_ar,phone,notes,active) on public.inventory_suppliers to authenticated;
create policy supplier_insert on public.inventory_suppliers for insert to authenticated with check ((select overback_private.inventory_manager()));
create policy supplier_update on public.inventory_suppliers for update to authenticated using ((select overback_private.inventory_manager())) with check ((select overback_private.inventory_manager()));
-- Inventory staff may read catalog identities, including disabled variants.
-- They cannot change catalog publication or pricing.
create policy inventory_variant_read on public.catalog_variants for select to authenticated using ((select overback_private.inventory_manager()));
create policy inventory_product_read on public.catalog_products for select to authenticated using ((select overback_private.inventory_manager()));

create function overback_private.post_inventory(p_operation text,p_request_id uuid,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 actor uuid:=auth.uid(); prior overback_private.inventory_requests%rowtype;
 supplier uuid; ref text; item jsonb; v uuid; lot uuid; receipt uuid;
 lotcode text; expiry date; qty integer; unit_cost numeric; total numeric:=0;
 bal public.inventory_balances%rowtype; batch public.inventory_lots%rowtype;
 delta bigint; expected bigint; counted bigint; value_delta numeric; why text; result_data jsonb;
begin
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if p_request_id is null or p_operation is null or p_operation not in ('receive','stocktake','damage')
  or jsonb_typeof(p_payload) is distinct from 'object' or octet_length(p_payload::text)>80000
 then raise exception 'invalid_inventory_request' using errcode='22023';end if;
 -- Concurrent retries with identical input return the same committed result.
 insert into overback_private.inventory_requests(request_id,actor_id,operation,payload)
 values(p_request_id,actor,p_operation,p_payload) on conflict do nothing;
 select * into strict prior from overback_private.inventory_requests where request_id=p_request_id for update;
 if prior.actor_id<>actor or prior.operation<>p_operation or prior.payload<>p_payload then
  raise exception 'inventory_request_conflict' using errcode='22023';end if;
 if prior.result is not null then return prior.result;end if;

 if p_operation='receive' then
  supplier:=(p_payload->>'supplier_id')::uuid;ref:=btrim(p_payload->>'supplier_reference');
  if supplier is null or ref is null or char_length(ref) not between 1 and 120
   or jsonb_typeof(p_payload->'lines') is distinct from 'array'
   or jsonb_array_length(p_payload->'lines') not between 1 and 50
  then raise exception 'invalid_receipt' using errcode='22023';end if;
  perform 1 from public.inventory_suppliers where id=supplier and active for share;
  if not found then raise exception 'supplier_unavailable' using errcode='22023';end if;
  -- Validate before posting and lock all variants in a deterministic order.
  for item in select value from jsonb_array_elements(p_payload->'lines') loop
   if jsonb_typeof(item) is distinct from 'object' or coalesce(item->>'quantity','') !~ '^[1-9][0-9]{0,6}$'
    or coalesce(item->>'unit_cost_yer','') !~ '^[0-9]{1,12}(\.[0-9]{1,4})?$'
    or coalesce(char_length(btrim(item->>'lot_code')),0) not between 1 and 100
   then raise exception 'invalid_receipt_line' using errcode='22023';end if;
   qty:=(item->>'quantity')::integer;unit_cost:=(item->>'unit_cost_yer')::numeric;
   expiry:=nullif(item->>'expires_on','')::date;
   if qty>1000000 or unit_cost<=0 or (expiry is not null and expiry<(now() at time zone 'Asia/Aden')::date) then
    raise exception 'invalid_receipt_line' using errcode='22023';end if;
   total:=total+qty*unit_cost;
  end loop;
  for v in select distinct (value->>'variant_id')::uuid from jsonb_array_elements(p_payload->'lines') order by 1 loop
   perform 1 from public.catalog_variants where id=v for share;
   if not found then raise exception 'variant_unavailable' using errcode='22023';end if;
   insert into public.inventory_balances(variant_id) values(v) on conflict do nothing;
   perform 1 from public.inventory_balances where variant_id=v for update;
  end loop;
  insert into public.purchase_receipts(supplier_id,supplier_reference,received_by,request_id,total_yer)
  values(supplier,ref,actor,p_request_id,total) returning id into receipt;
  for item in select value from jsonb_array_elements(p_payload->'lines') loop
   v:=(item->>'variant_id')::uuid;qty:=(item->>'quantity')::integer;
   unit_cost:=(item->>'unit_cost_yer')::numeric;lotcode:=btrim(item->>'lot_code');expiry:=nullif(item->>'expires_on','')::date;
   insert into public.inventory_lots(variant_id,receipt_id,lot_code,expires_on,received_quantity,quantity,acquisition_unit_cost_yer)
    values(v,receipt,lotcode,expiry,qty,qty,unit_cost) returning id into lot;
   update public.inventory_balances set quantity=quantity+qty,stock_value_yer=stock_value_yer+qty*unit_cost,updated_at=now() where variant_id=v;
   insert into public.inventory_movements(variant_id,lot_id,receipt_id,kind,quantity_delta,value_delta_yer,reason,actor_id,request_id)
    values(v,lot,receipt,'receipt',qty,qty*unit_cost,'استلام مشتريات',actor,p_request_id);
  end loop;
  result_data:=jsonb_build_object('receipt_id',receipt,'total_yer',total::text);
 else
  lot:=(p_payload->>'lot_id')::uuid;why:=btrim(p_payload->>'reason');
  if coalesce(p_payload->>'expected_quantity','') !~ '^[0-9]{1,10}$'
   or coalesce(p_payload->>'counted_quantity','') !~ '^[0-9]{1,10}$'
   or coalesce(char_length(why),0) not between 1 and 500 then raise exception 'invalid_count' using errcode='22023';end if;
  expected:=(p_payload->>'expected_quantity')::bigint;counted:=(p_payload->>'counted_quantity')::bigint;
  if expected>1000000000 or counted>1000000000 then raise exception 'invalid_count' using errcode='22023';end if;
  select variant_id into v from public.inventory_lots where id=lot;
  if not found then raise exception 'lot_unavailable' using errcode='22023';end if;
  -- All stock writes lock balance before lot, including later order reservations.
  select * into strict bal from public.inventory_balances where variant_id=v for update;
  select * into strict batch from public.inventory_lots where id=lot for update;
  if batch.quantity<>expected then raise exception 'stale_stock_count' using errcode='40001';end if;
  delta:=counted-batch.quantity;
  if p_operation='damage' and delta>=0 then raise exception 'invalid_damage_count' using errcode='22023';end if;
  if delta=0 then result_data:=jsonb_build_object('changed',false);
  else
   -- Value adjustments use current moving average; a zero balance cannot acquire
   -- value through a count increase. Use a purchase receipt for new stock.
   if bal.quantity=0 or bal.quantity+delta<0 then raise exception 'invalid_stock_balance' using errcode='22023';end if;
   value_delta:=case when bal.quantity+delta=0 then -bal.stock_value_yer else round(delta*bal.stock_value_yer/bal.quantity,6) end;
   update public.inventory_lots set quantity=counted where id=lot;
   update public.inventory_balances set quantity=quantity+delta,stock_value_yer=stock_value_yer+value_delta,updated_at=now() where variant_id=v;
   insert into public.inventory_movements(variant_id,lot_id,kind,quantity_delta,value_delta_yer,reason,actor_id,request_id)
    values(v,lot,p_operation,delta,value_delta,why,actor,p_request_id);
   result_data:=jsonb_build_object('changed',true,'quantity',counted::text);
  end if;
 end if;
 update overback_private.inventory_requests set result=result_data where request_id=p_request_id;
 return result_data;
end;
$fn$;
revoke all on function overback_private.post_inventory(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function overback_private.post_inventory(text,uuid,jsonb) to authenticated;
create function public.overback_post_inventory(p_operation text,p_request_id uuid,p_payload jsonb)
returns jsonb language sql security invoker set search_path='' as $fn$
 select overback_private.post_inventory(p_operation,p_request_id,p_payload)
$fn$;
revoke all on function public.overback_post_inventory(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.overback_post_inventory(text,uuid,jsonb) to authenticated;
-- Public read-only stock indicator, no private cost or supplier information.
-- Expiry date is inclusive, using Yemen business date. Reservations will subtract
-- held quantities in the checkout migration; this is not yet purchase authorization.
create function overback_private.catalog_in_stock(p_variant uuid)
returns boolean language sql stable security definer set search_path='' as $fn$
 select exists(select 1 from public.catalog_variants v join public.catalog_products p on p.id=v.product_id
 join public.catalog_categories c on c.id=p.category_id
 join public.inventory_lots l on l.variant_id=v.id
 where v.id=p_variant and v.active and p.active and c.active and l.quantity>0
 and (l.expires_on is null or l.expires_on >= (now() at time zone 'Asia/Aden')::date))
$fn$;
revoke all on function overback_private.catalog_in_stock(uuid) from public,anon,authenticated;
-- No public execute on the private function: grant only what an invoker view needs.
grant usage on schema overback_private to anon;
grant execute on function overback_private.catalog_in_stock(uuid) to anon,authenticated;
-- Existing view column order is preserved; new stock flag appended.
create or replace view public.catalog_offers with (security_invoker=true) as
select v.id as variant_id,p.id as product_id,c.id as category_id,c.name_ar as category_name,
 p.name_ar as product_name,v.name_ar as variant_name,p.description,p.image_url,pr.region_id,
 cu.code as currency_code,pr.price_yer as price_sort,pr.price_yer::text as price_yer,
 (case when cu.code='YER' then pr.price_yer else round(pr.price_yer/nullif(fx.yer_per_unit,0),2) end)::text as display_price,
 fx.rate_id,
 concat(p.name_ar,' ',v.name_ar,' ',c.name_ar,' ',v.sku) as search_text,
 overback_private.catalog_in_stock(v.id) as in_stock
from public.catalog_prices pr join public.catalog_variants v on v.id=pr.variant_id
join public.catalog_products p on p.id=v.product_id
join public.catalog_categories c on c.id=p.category_id
join public.pricing_regions r on r.id=pr.region_id
cross join public.currencies cu
left join public.current_exchange_rates fx on fx.region_id=pr.region_id and fx.currency_code=cu.code
where pr.active and v.active and p.active and c.active and r.active and cu.enabled
and (cu.code='YER' or (fx.rate_id is not null and round(pr.price_yer/nullif(fx.yer_per_unit,0),2)>0));
