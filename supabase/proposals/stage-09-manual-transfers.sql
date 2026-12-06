-- Stage 09 candidate. Do not enable checkout until fulfillment and finance are complete.
-- Destination identity is immutable; disable and create a new account when changing it.
create function overback_private.payment_manager()
returns boolean language sql stable security definer set search_path='' as $fn$
 select overback_private.checkout_customer() and exists(select 1 from public.staff_memberships m where m.user_id=auth.uid() and m.active and m.role in ('owner','admin','accountant'))
$fn$;
revoke all on function overback_private.payment_manager() from public,anon,authenticated;
grant execute on function overback_private.payment_manager() to authenticated;
create table public.payment_destinations(
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('bank','wallet')),
 provider text not null check(char_length(btrim(provider)) between 1 and 100),
 beneficiary text not null check(char_length(btrim(beneficiary)) between 1 and 120),
 account_number text not null check(account_number ~ '^[A-Za-z0-9+._-]{3,100}$'),
 currency_code text not null references public.currencies(code),
 region_id uuid references public.pricing_regions(id),
 instructions text not null default '' check(char_length(instructions)<=500),
 active boolean not null default false,
 created_at timestamptz not null default clock_timestamp()
);
create unique index payment_destination_identity on public.payment_destinations(kind,lower(btrim(provider)),lower(account_number),currency_code,coalesce(region_id,'00000000-0000-0000-0000-000000000000'::uuid));
alter table public.payment_destinations enable row level security;
revoke all on public.payment_destinations from public,anon,authenticated;
grant select on public.payment_destinations to authenticated;
grant insert(kind,provider,beneficiary,account_number,currency_code,region_id,instructions,active),update(instructions,active) on public.payment_destinations to authenticated;
create policy payment_destination_staff_read on public.payment_destinations for select to authenticated using((select overback_private.payment_manager()));
create policy payment_destination_customer_read on public.payment_destinations for select to authenticated using((select overback_private.checkout_customer()) and active and exists(select 1 from public.currencies c where c.code=currency_code and c.enabled) and (region_id is null or exists(select 1 from public.pricing_regions r where r.id=region_id and r.active)));
create policy payment_destination_staff_insert on public.payment_destinations for insert to authenticated with check((select overback_private.payment_manager()));
create policy payment_destination_staff_update on public.payment_destinations for update to authenticated using((select overback_private.payment_manager())) with check((select overback_private.payment_manager()));
alter table public.customer_orders drop constraint customer_orders_payment_method_check;
alter table public.customer_orders add constraint customer_orders_payment_method_check check(payment_method in ('cash_on_delivery','manual_transfer'));
create table public.order_transfers(
 order_id uuid primary key references public.customer_orders(id) on delete restrict,
 destination_id uuid not null references public.payment_destinations(id) on delete restrict,
 destination_snapshot jsonb not null,
 currency_code text not null references public.currencies(code),
 expected_amount numeric(26,2) not null check(expected_amount>0),
 status text not null default 'awaiting_proof' check(status in ('awaiting_proof','submitted','verified','rejected')),
 proof_due_at timestamptz not null,
 receipt_path text unique,
 customer_reference text check(char_length(customer_reference) between 1 and 120),
 submitted_at timestamptz,
 verified_reference text,
 verified_amount numeric(26,2),
 reviewed_by uuid,
 reviewed_at timestamptz,
 review_note text,
 check((receipt_path is null and submitted_at is null and customer_reference is null) or (receipt_path=order_id::text||'/receipt' and submitted_at is not null and customer_reference is not null)),
 check(status not in ('submitted','verified') or receipt_path is not null),
 check(status<>'verified' or (verified_reference is not null and verified_amount=expected_amount and reviewed_at is not null and reviewed_by is not null)),
 check(status<>'rejected' or (reviewed_at is not null and reviewed_by is not null and char_length(btrim(review_note))>=3))
);
-- Only verified references reserve the unique key; an unverified claim cannot block a genuine payment.
create unique index verified_transfer_reference on public.order_transfers(
 (destination_snapshot->>'kind'),lower(btrim(destination_snapshot->>'provider')),lower(destination_snapshot->>'account_number'),currency_code,verified_reference
) where status='verified';
alter table public.order_transfers enable row level security;
revoke all on public.order_transfers from public,anon,authenticated;
grant select on public.order_transfers to authenticated;
create policy transfer_owner_read on public.order_transfers for select to authenticated using((select overback_private.checkout_customer()) and exists(select 1 from public.customer_orders o where o.id=order_id and o.customer_id=(select auth.uid())));
create policy transfer_staff_read on public.order_transfers for select to authenticated using((select overback_private.payment_manager()));
-- Private, immutable, one receipt per order. Never use the public catalog-media bucket.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('payment-receipts','payment-receipts',false,2097152,array['image/jpeg','image/png','image/webp']);
create policy payment_receipt_upload on storage.objects for insert to authenticated with check (
 bucket_id='payment-receipts' and (select overback_private.checkout_customer()) and exists(
 select 1 from public.order_transfers t join public.customer_orders o on o.id=t.order_id
 where name=t.order_id::text||'/receipt' and o.customer_id=(select auth.uid()) and o.status='pending_confirmation' and t.status='awaiting_proof' and t.proof_due_at>clock_timestamp()
 )
);
create policy payment_receipt_read on storage.objects for select to authenticated using (
 bucket_id='payment-receipts' and ((select overback_private.payment_manager()) or ((select overback_private.checkout_customer()) and exists(select 1 from public.order_transfers t join public.customer_orders o on o.id=t.order_id where name=t.order_id::text||'/receipt' and o.customer_id=(select auth.uid()))))
);
create function overback_private.place_order(p_hold uuid,p_destination uuid)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); h overback_private.checkout_holds%rowtype; existing uuid; order_key uuid;
 addr jsonb; item jsonb; v uuid; product record; destination public.payment_destinations%rowtype; method text;
begin
 if not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'checkout_requires_read_committed' using errcode='25000';end if;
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

revoke all on function overback_private.place_order(uuid,uuid) from public,anon,authenticated;
create or replace function overback_private.place_cod_order(p_hold uuid)
returns uuid language sql volatile security definer set search_path='' as $fn$
 select overback_private.place_order(p_hold,null)
$fn$;
create function overback_private.place_transfer_order(p_hold uuid,p_destination uuid)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
begin
 if p_destination is null then raise exception 'payment_destination_required' using errcode='22023';end if;
 return overback_private.place_order(p_hold,p_destination);
end $fn$;
revoke all on function overback_private.place_transfer_order(uuid,uuid) from public,anon,authenticated;
grant execute on function overback_private.place_transfer_order(uuid,uuid) to authenticated;
create function public.overback_place_transfer_order(p_hold uuid,p_destination uuid)
returns uuid language sql volatile security invoker set search_path='' as $fn$
 select overback_private.place_transfer_order(p_hold,p_destination)
$fn$;
revoke all on function public.overback_place_transfer_order(uuid,uuid) from public,anon,authenticated;
grant execute on function public.overback_place_transfer_order(uuid,uuid) to authenticated;
create function overback_private.submit_transfer(p_order uuid,p_reference text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare t public.order_transfers%rowtype;o public.customer_orders%rowtype;ref text:=btrim(p_reference);
begin
 if not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 if ref is null or char_length(ref) not between 1 and 120 then raise exception 'invalid_reference' using errcode='22023';end if;
 select * into o from public.customer_orders where id=p_order and customer_id=auth.uid() and payment_method='manual_transfer' for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 select * into strict t from public.order_transfers where order_id=o.id for update;
 if t.status='submitted' and t.customer_reference=ref then return t.status;end if;
 if o.status<>'pending_confirmation' or t.status<>'awaiting_proof' then raise exception 'invalid_transfer_state' using errcode='22023';end if;
 if not exists(select 1 from storage.objects s where s.bucket_id='payment-receipts' and s.name=o.id::text||'/receipt') then raise exception 'receipt_missing' using errcode='22023';end if;
 update public.order_transfers set status='submitted',receipt_path=o.id::text||'/receipt',customer_reference=ref,submitted_at=clock_timestamp() where order_id=o.id;
 return 'submitted';
end $fn$;
revoke all on function overback_private.submit_transfer(uuid,text) from public,anon,authenticated;
grant execute on function overback_private.submit_transfer(uuid,text) to authenticated;
create function public.overback_submit_transfer(p_order uuid,p_reference text)
returns text language sql volatile security invoker set search_path='' as $fn$
 select overback_private.submit_transfer(p_order,p_reference)
$fn$;
revoke all on function public.overback_submit_transfer(uuid,text) from public,anon,authenticated;
grant execute on function public.overback_submit_transfer(uuid,text) to authenticated;
-- Review is manual verification against actual account records, NOT image approval.
-- Rejection releases the order only after reviewer verifies no funds were received.
-- Late/unmatched/partial receipts require manual reconciliation; never auto-cancel paid orders.
create function overback_private.review_transfer(p_order uuid,p_action text,p_reference text,p_amount text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare t public.order_transfers%rowtype;o public.customer_orders%rowtype;ref text:=upper(btrim(p_reference));note text:=btrim(p_note);amount numeric;
begin
 if not overback_private.payment_manager() then raise exception 'payment_access_denied' using errcode='42501';end if;
 if p_action is null or p_action not in ('verify','reject') or note is null or char_length(note) not between 3 and 500 then raise exception 'invalid_review' using errcode='22023';end if;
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
revoke all on function overback_private.review_transfer(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function overback_private.review_transfer(uuid,text,text,text,text) to authenticated;
create function public.overback_review_transfer(p_order uuid,p_action text,p_reference text,p_amount text,p_note text)
returns text language sql volatile security invoker set search_path='' as $fn$
 select overback_private.review_transfer(p_order,p_action,p_reference,p_amount,p_note)
$fn$;
revoke all on function public.overback_review_transfer(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.overback_review_transfer(uuid,text,text,text,text) to authenticated;
create or replace function overback_private.change_order(p_order uuid,p_action text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); staff boolean; o public.customer_orders%rowtype; next_status text;
begin
 if not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 staff:=overback_private.order_manager();
 if p_action is null or p_action not in ('confirm','cancel') then raise exception 'invalid_order_action' using errcode='22023';end if;
 select * into o from public.customer_orders where id=p_order and (customer_id=actor or staff) for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 if o.payment_method='manual_transfer' then
  if p_action='confirm' and not exists(select 1 from public.order_transfers t where t.order_id=o.id and t.status='verified') then raise exception 'payment_not_verified' using errcode='22023';end if;
  if p_action='cancel' and o.status<>'cancelled' then raise exception 'transfer_review_required' using errcode='22023';end if;
 end if;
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

-- A customer can recover a completed upload after a lost connection or app restart.
-- Invoker privileges retain the existing order and storage RLS; no signed URL or file is returned.
create function public.overback_receipt_present(p_order uuid)
returns boolean language plpgsql stable security invoker set search_path='' as $fn$
begin
 if not overback_private.checkout_customer() or not exists(
  select 1 from public.customer_orders o join public.order_transfers t on t.order_id=o.id
  where o.id=p_order and o.customer_id=auth.uid() and o.payment_method='manual_transfer'
 ) then raise exception 'order_unavailable' using errcode='42501';end if;
 return exists(select 1 from storage.objects s where s.bucket_id='payment-receipts' and s.name=p_order::text||'/receipt');
end $fn$;
revoke all on function public.overback_receipt_present(uuid) from public,anon,authenticated;
grant execute on function public.overback_receipt_present(uuid) to authenticated;
