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
