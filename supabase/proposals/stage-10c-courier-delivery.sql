-- Stage 10C candidate: courier custody, delivery outcome, exact COD collection and receipt by finance.
-- No accounting journal, partial collection, refunds or cash movements outside the recorded handover.
alter table public.customer_orders drop constraint customer_orders_status_check;
alter table public.customer_orders add constraint customer_orders_status_check check(status in ('pending_confirmation','confirmed','preparing','ready_for_dispatch','out_for_delivery','delivery_failed','delivered','returned_to_warehouse','cancelled'));
create table overback_private.delivery_outcomes(
 order_id uuid primary key references overback_private.order_stock_issues(order_id) on delete restrict,
 courier_id uuid not null references public.staff_memberships(user_id) on delete restrict,
 outcome text not null check(outcome in ('delivered','delivery_failed')),
 note text not null check(char_length(btrim(note)) between 3 and 500),
 created_at timestamptz not null default clock_timestamp()
);
create table overback_private.courier_collections(
 order_id uuid primary key references overback_private.delivery_outcomes(order_id) on delete restrict,
 courier_id uuid not null references public.staff_memberships(user_id) on delete restrict,
 currency_code text not null references public.currencies(code),
 amount numeric(26,2) not null check(amount>0),
 amount_yer numeric(18,0) not null check(amount_yer>0),
 collected_at timestamptz not null default clock_timestamp()
);
create table overback_private.courier_settlements(
 order_id uuid primary key references overback_private.courier_collections(order_id) on delete restrict,
 received_by uuid not null,
 received_amount numeric(26,2) not null check(received_amount>0),
 note text not null check(char_length(btrim(note)) between 3 and 500),
 received_at timestamptz not null default clock_timestamp()
);
alter table overback_private.delivery_outcomes enable row level security;
alter table overback_private.courier_collections enable row level security;
alter table overback_private.courier_settlements enable row level security;
revoke all on overback_private.delivery_outcomes,overback_private.courier_collections,overback_private.courier_settlements from public,anon,authenticated;
create function overback_private.courier_access()
returns boolean language sql stable security definer set search_path='' as $fn$
 select overback_private.checkout_customer() and exists(select 1 from public.staff_memberships m where m.user_id=auth.uid() and m.active and m.role='courier')
$fn$;
revoke all on function overback_private.courier_access() from public,anon,authenticated;
create function overback_private.courier_queue(p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.courier_access() then raise exception 'courier_access_denied' using errcode='42501';end if;
 if p_page is null or p_page not between 0 and 10000 then raise exception 'invalid_page' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q)) from (
  select o.id as order_id,o.status,o.address_snapshot->>'area_name' as area_name,
   case when o.status='out_for_delivery' then o.address_snapshot->>'recipient' end as recipient,
   case when o.status='out_for_delivery' then o.address_snapshot->>'phone' end as phone,
   case when o.status='out_for_delivery' then o.address_snapshot->>'details' end as details,
   o.payment_method,o.currency_code,
   (case when o.payment_method='cash_on_delivery' then o.total_display else 0 end)::text as due_at_delivery,
   c.amount::text as collected_amount, s.received_at as settled_at, d.note as outcome_note,i.issued_at
  from overback_private.order_stock_issues i join public.customer_orders o on o.id=i.order_id
  left join overback_private.delivery_outcomes d on d.order_id=o.id
  left join overback_private.courier_collections c on c.order_id=o.id
  left join overback_private.courier_settlements s on s.order_id=o.id
  where i.courier_id=auth.uid() and o.status in ('out_for_delivery','delivery_failed','delivered','returned_to_warehouse')
  order by (o.status='out_for_delivery') desc,i.issued_at desc,o.id limit 21 offset p_page*20
 )q),'[]'::jsonb);
end $fn$;
revoke all on function overback_private.courier_queue(integer) from public,anon,authenticated;
grant execute on function overback_private.courier_queue(integer) to authenticated;
create function public.overback_courier_queue(p_page integer)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.courier_queue(p_page) $fn$;
revoke all on function public.overback_courier_queue(integer) from public,anon,authenticated;
grant execute on function public.overback_courier_queue(integer) to authenticated;

create function overback_private.record_delivery(p_order uuid,p_outcome text,p_amount text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype;i overback_private.order_stock_issues%rowtype;
 prior overback_private.delivery_outcomes%rowtype; why text:=btrim(p_note); amount numeric;
begin
 if not overback_private.courier_access() then raise exception 'courier_access_denied' using errcode='42501';end if;
 if p_outcome is null or p_outcome not in ('delivered','delivery_failed') or why is null or char_length(why) not between 3 and 500 or p_amount is null or p_amount !~ '^[0-9]{1,24}(\.[0-9]{1,2})?$' then raise exception 'invalid_delivery' using errcode='22023';end if;
 amount:=p_amount::numeric;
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
  insert into overback_private.courier_collections(order_id,courier_id,currency_code,amount,amount_yer) values(o.id,auth.uid(),o.currency_code,amount,o.total_yer);
 end if;
 update public.customer_orders set status=p_outcome,updated_at=clock_timestamp() where id=o.id;
 insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(o.id,auth.uid(),o.status,p_outcome,'courier_outcome');
 return p_outcome;
end $fn$;
revoke all on function overback_private.record_delivery(uuid,text,text,text) from public,anon,authenticated;
grant execute on function overback_private.record_delivery(uuid,text,text,text) to authenticated;
create function public.overback_record_delivery(p_order uuid,p_outcome text,p_amount text,p_note text)
returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.record_delivery(p_order,p_outcome,p_amount,p_note) $fn$;
revoke all on function public.overback_record_delivery(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.overback_record_delivery(uuid,text,text,text) to authenticated;

create function overback_private.collection_queue(p_settled boolean,p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.payment_manager() then raise exception 'payment_access_denied' using errcode='42501';end if;
 if p_settled is null or p_page is null or p_page not between 0 and 10000 then raise exception 'invalid_queue' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q)) from (
  select c.order_id,c.courier_id,coalesce(p.display_name,u.email) as courier_label,c.currency_code,c.amount::text as amount,c.amount_yer::text as amount_yer,c.collected_at,
   s.received_amount::text as received_amount,s.received_at,s.note
  from overback_private.courier_collections c join auth.users u on u.id=c.courier_id left join public.customer_profiles p on p.user_id=c.courier_id
  left join overback_private.courier_settlements s on s.order_id=c.order_id
  where (s.order_id is not null)=p_settled order by c.collected_at,c.order_id limit 21 offset p_page*20
 )q),'[]'::jsonb);
end $fn$;
revoke all on function overback_private.collection_queue(boolean,integer) from public,anon,authenticated;
grant execute on function overback_private.collection_queue(boolean,integer) to authenticated;
create function public.overback_collection_queue(p_settled boolean,p_page integer)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.collection_queue(p_settled,p_page) $fn$;
revoke all on function public.overback_collection_queue(boolean,integer) from public,anon,authenticated;
grant execute on function public.overback_collection_queue(boolean,integer) to authenticated;

create function overback_private.settle_collection(p_order uuid,p_amount text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare c overback_private.courier_collections%rowtype; prior overback_private.courier_settlements%rowtype; amount numeric; why text:=btrim(p_note);
begin
 if not overback_private.payment_manager() then raise exception 'payment_access_denied' using errcode='42501';end if;
 if p_amount is null or p_amount !~ '^[0-9]{1,24}(\.[0-9]{1,2})?$' or why is null or char_length(why) not between 3 and 500 then raise exception 'invalid_settlement' using errcode='22023';end if;
 amount:=p_amount::numeric;
 select * into c from overback_private.courier_collections where order_id=p_order for update;
 if not found or amount<>c.amount then raise exception 'collection_mismatch' using errcode='22023';end if;
 select * into prior from overback_private.courier_settlements where order_id=p_order;
 if found then
  if prior.received_amount=amount and prior.note=why then return 'settled';end if;
  raise exception 'settlement_conflict' using errcode='22023';
 end if;
 insert into overback_private.courier_settlements(order_id,received_by,received_amount,note) values(p_order,auth.uid(),amount,why);
 return 'settled';
end $fn$;
revoke all on function overback_private.settle_collection(uuid,text,text) from public,anon,authenticated;
grant execute on function overback_private.settle_collection(uuid,text,text) to authenticated;
create function public.overback_settle_collection(p_order uuid,p_amount text,p_note text)
returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.settle_collection(p_order,p_amount,p_note) $fn$;
revoke all on function public.overback_settle_collection(uuid,text,text) from public,anon,authenticated;
grant execute on function public.overback_settle_collection(uuid,text,text) to authenticated;

-- After courier outcome is introduced, require a recorded failed delivery before restocking.
create or replace function overback_private.return_dispatched_order(p_order uuid,p_reason text)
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
 
create or replace function overback_private.dispatch_queue(p_status text,p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if p_status is null or p_status not in ('ready_for_dispatch','out_for_delivery','delivery_failed','returned_to_warehouse') or p_page is null or p_page not between 0 and 10000 then raise exception 'invalid_queue' using errcode='22023';end if;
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
