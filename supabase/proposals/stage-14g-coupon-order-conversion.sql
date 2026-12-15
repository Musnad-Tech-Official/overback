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
