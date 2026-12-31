-- One optional collection point per active pricing region. Prices are rechecked at handoff.
create table overback_private.pickup_points(
 region_id uuid primary key references public.pricing_regions(id),
 location text not null check(char_length(location) between 5 and 240),
 hours text not null check(char_length(hours) between 3 and 120),
 active boolean not null default false
);
create table overback_private.pickup_orders(
 id uuid primary key default gen_random_uuid(),
 customer_id uuid not null references auth.users(id),
 request_id uuid not null,
 region_id uuid not null references overback_private.pickup_points(region_id),
 location text not null, hours text not null, phone text not null,
 created_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null,
 state text not null check(state in ('pending','ready','cancelled','collected')),
 code text not null default upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)),
 lines jsonb not null, quote jsonb not null,
 handled_by uuid, sale_id uuid unique references overback_private.pos_sales(id),
 unique(customer_id,request_id),check((state='collected')=(sale_id is not null))
);
create index pickup_owner_history on overback_private.pickup_orders(customer_id,created_at desc);
create index pickup_work_queue on overback_private.pickup_orders(state,expires_at);
create table overback_private.pickup_lots(
 pickup_id uuid references overback_private.pickup_orders(id),
 lot_id uuid references public.inventory_lots(id),
 quantity integer not null check(quantity between 1 and 99),
 primary key(pickup_id,lot_id)
);
create index pickup_lot_scope on overback_private.pickup_lots(lot_id);
alter table overback_private.pickup_points enable row level security;
alter table overback_private.pickup_orders enable row level security;
alter table overback_private.pickup_lots enable row level security;
revoke all on overback_private.pickup_points,overback_private.pickup_orders,overback_private.pickup_lots from public,anon,authenticated;

create or replace function overback_private.held_quantity(p_lot uuid)
returns bigint language sql stable security invoker set search_path='' as $fn$
 select (select coalesce(sum(a.quantity),0)::bigint from overback_private.checkout_allocations a
 join overback_private.checkout_holds h on h.id=a.hold_id
 where a.lot_id=p_lot and h.released_at is null and (h.converted_at is not null or h.expires_at>statement_timestamp()))
 + (select coalesce(sum(l.quantity),0)::bigint from overback_private.pickup_lots l
 join overback_private.pickup_orders o on o.id=l.pickup_id
 where l.lot_id=p_lot and o.state in ('pending','ready') and o.expires_at>statement_timestamp())
$fn$;

-- Same pricing rules and snapshot shape as POS for YER. The customer cannot post a sale.
create function overback_private.pickup_quote(p_region uuid,p_currency text,p_lines jsonb)
returns jsonb language plpgsql stable security invoker set search_path='' as $fn$
declare item jsonb;v uuid;qty integer;offer record; rate numeric:=1;rate_key uuid; total numeric:=0;seen uuid[]:='{}'; snapshots jsonb:='[]';available bigint;
begin
 if not overback_private.checkout_customer() then raise exception 'pos_access_denied' using errcode='42501';end if;
 if p_region is null or p_currency is null or p_currency<>'YER' or jsonb_typeof(p_lines) is distinct from 'array' then raise exception 'invalid_pos_quote' using errcode='22023';end if;
 if jsonb_array_length(p_lines) not between 1 and 30 or octet_length(p_lines::text)>10000 then raise exception 'invalid_pos_quote' using errcode='22023';end if;
 if not exists(select 1 from public.pricing_regions where id=p_region and active) or not exists(select 1 from public.currencies where code=p_currency and enabled) then raise exception 'pos_region_currency_unavailable' using errcode='22023';end if;
 for item in select value from jsonb_array_elements(p_lines) order by value->>'variant_id' loop
  if jsonb_typeof(item) is distinct from 'object' or coalesce(item->>'quantity','') !~ '^[1-9][0-9]?$' then raise exception 'invalid_pos_line' using errcode='22023';end if;
  v:=(item->>'variant_id')::uuid;qty:=(item->>'quantity')::integer;
  if v is null or v=any(seen) then raise exception 'duplicate_or_missing_variant' using errcode='22023';end if;
  seen:=array_append(seen,v);
  select o.* into offer from public.catalog_offers o where o.variant_id=v and o.region_id=p_region and o.currency_code=p_currency;
  if not found then raise exception 'offer_unavailable' using errcode='22023';end if;
  select coalesce(sum(greatest(l.quantity-overback_private.held_quantity(l.id),0)),0) into available from public.inventory_lots l where l.variant_id=v and (l.expires_on is null or l.expires_on >=(statement_timestamp() at time zone 'Asia/Aden')::date);
  if available<qty then raise exception 'insufficient_stock' using errcode='22023';end if;
  total:=total+offer.display_price::numeric*qty;
  snapshots:=snapshots||jsonb_build_array(jsonb_build_object('variant_id',v,'quantity',qty,'product_name',offer.product_name,'variant_name',offer.variant_name,'unit_yer',offer.price_yer,'unit_display',offer.display_price));
 end loop;
 if total<=0 or total<>round(total,2) then raise exception 'invalid_pos_total' using errcode='22023';end if;
 return jsonb_build_object('region_id',p_region,'currency',p_currency,'rate_id',rate_key,'yer_per_unit',rate::text,'lines',snapshots,'total_display',total::text,'total_yer',round(total*rate,6)::text);
end $fn$;
revoke all on function overback_private.pickup_quote(uuid,text,jsonb) from public,anon,authenticated;
create function overback_private.store_pickup(p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 op text:=p_input->>'action'; actor uuid:=auth.uid(); staff boolean:=overback_private.order_manager();
 regional uuid:=(p_input->>'region')::uuid; req uuid:=(p_input->>'request')::uuid;
 selected uuid:=(p_input->>'id')::uuid; line jsonb; batch record; v uuid; n int; take_n int;
 o overback_private.pickup_orders%rowtype; pt overback_private.pickup_points%rowtype;
 q jsonb; phone_no text:=btrim(p_input->>'phone'); sale uuid; acc uuid; t timestamptz:=clock_timestamp();
 pg integer:=coalesce((p_input->>'page')::integer,0); till timestamptz;
begin
 if actor is null or not overback_private.checkout_customer() then raise exception 'login_required' using errcode='42501';end if;
 if pg not between 0 and 10000 or octet_length(p_input::text)>60000 then raise exception 'invalid_pickup';end if;
 if op='configure' then
  if not exists(select from public.staff_memberships where user_id=actor and role='owner' and active) then raise exception 'owner_required' using errcode='42501';end if;
  if not exists(select from public.pricing_regions where id=regional and active) then raise exception 'invalid_region';end if;
  insert into overback_private.pickup_points(region_id,location,hours,active)
   values(regional,btrim(p_input->>'location'),btrim(p_input->>'hours'),(p_input->>'enabled')::boolean)
   on conflict(region_id) do update set location=excluded.location,hours=excluded.hours,active=excluded.active;
  return '{"saved":true}'::jsonb;
 elsif op='points' then
  if not staff then raise exception 'staff_required' using errcode='42501';end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'label',r.name_ar,'location',p.location,'hours',p.hours,'active',coalesce(p.active,false)) order by r.name_ar),'[]'::jsonb)
   from public.pricing_regions r left join overback_private.pickup_points p on p.region_id=r.id where r.active);
 elsif op in ('mine','queue') then
  if op='queue' and not staff then raise exception 'staff_required' using errcode='42501';end if;
  return (select coalesce(jsonb_agg(to_jsonb(a) order by a.priority,a.created_at desc,a.id),'[]'::jsonb) from (
   select r.id,r.created_at,r.location,r.hours,r.expires_at,r.phone,r.sale_id,
    case when op='mine' and r.state='ready' and r.expires_at>t then r.code end as code,
    case when r.state in ('ready','pending') and r.expires_at<=t then 'expired' else r.state end as status,
    case when r.state in ('ready','pending') and r.expires_at>t then 0 else 1 end as priority,
    r.quote->>'total_display' as total,r.quote->'lines' as items
   from overback_private.pickup_orders r where (op='mine' and r.customer_id=actor) or (op='queue' and staff)
   order by priority,r.created_at desc,r.id limit 21 offset pg*20
  )a);
 elsif op in ('point','quote','reserve') then
  if op='reserve' then
   if req is null or coalesce(phone_no,'') !~ '^[+]?[0-9]{7,15}$' then raise exception 'invalid_phone';end if;
   perform pg_advisory_xact_lock(hashtextextended(actor::text,847201));
   select * into o from overback_private.pickup_orders where customer_id=actor and request_id=req;
   if found then
    if (o.lines,o.region_id,o.phone,o.quote) is distinct from (p_input->'lines',regional,phone_no,p_input->'quote') then raise exception 'pickup_conflict';end if;
    return jsonb_build_object('id',o.id);
   end if;
   if exists(select from overback_private.pickup_orders where customer_id=actor and state in ('pending','ready') and expires_at>t) then raise exception 'active_pickup';end if;
  end if;
  select p.* into pt from overback_private.pickup_points p join public.pricing_regions r on r.id=p.region_id
   where p.region_id=regional and p.active and r.active for share of p;
  if not found then
   if op='point' then return null;end if;
   raise exception 'pickup_disabled';
  end if;
  if op='point' then return jsonb_build_object('location',pt.location,'hours',pt.hours);end if;
  perform overback_private.require_commercial_accounting();
  if op='reserve' then
   if (pt.location,pt.hours) is distinct from (p_input->>'location',p_input->>'hours') then raise exception 'point_changed';end if;
   if jsonb_typeof(p_input->'lines') is distinct from 'array' or jsonb_array_length(p_input->'lines') not between 1 and 30 then raise exception 'invalid_pickup';end if;
   for v in select distinct (value->>'variant_id')::uuid from jsonb_array_elements(p_input->'lines') order by 1 loop
    update public.inventory_balances set quantity=quantity where variant_id=v;
    if not found then raise exception 'insufficient_stock';end if;
   end loop;
  end if;
  q:=overback_private.pickup_quote(regional,'YER',p_input->'lines');
  if op='quote' then return jsonb_build_object('quote',q,'request',gen_random_uuid(),'location',pt.location,'hours',pt.hours);end if;
  if q is distinct from p_input->'quote' then raise exception 'price_changed';end if;
  till:=clock_timestamp()+interval '24 hours';
  insert into overback_private.pickup_orders(customer_id,request_id,region_id,location,hours,phone,state,expires_at,lines,quote)
   values(actor,req,regional,pt.location,pt.hours,phone_no,'pending',till,p_input->'lines',q) returning * into o;
  for line in select value from jsonb_array_elements(q->'lines') loop
   n:=(line->>'quantity')::int;
   for batch in select l.id,l.quantity from public.inventory_lots l where l.variant_id=(line->>'variant_id')::uuid
    and l.quantity>0 and (l.expires_on is null or l.expires_on>=(till at time zone 'Asia/Aden')::date)
    order by l.expires_on nulls last,l.received_at,l.id for update loop
    take_n:=least(n,greatest(0,batch.quantity-overback_private.held_quantity(batch.id)));
    if take_n>0 then insert into overback_private.pickup_lots values(o.id,batch.id,take_n);n:=n-take_n;end if;
    exit when n=0;
   end loop;
   if n>0 then raise exception 'insufficient_stock';end if;
  end loop;
  return jsonb_build_object('id',o.id);
 end if;
 if op is null or op not in ('ready','cancel','collect') then raise exception 'invalid_pickup';end if;
 select * into o from overback_private.pickup_orders where id=selected and (staff or (op='cancel' and customer_id=actor)) for update;
 if not found then raise exception 'not_authorized' using errcode='42501';end if;
 if op='cancel' and o.state='cancelled' or op='ready' and o.state='ready' then return jsonb_build_object('id',o.id);end if;
 if op='collect' and o.state='collected' then
  if o.handled_by=actor and exists(select from overback_private.pos_sales where id=o.sale_id and cash_account_id=(p_input->>'account')::uuid and amount=(p_input->>'amount')::numeric)
   then return jsonb_build_object('id',o.id,'sale',o.sale_id);end if;
  raise exception 'pickup_conflict';
 end if;
 if o.expires_at<=clock_timestamp() or o.state not in ('pending','ready') then raise exception 'pickup_closed';end if;
 if op='collect' then
  if o.state<>'ready' or upper(btrim(p_input->>'code')) is distinct from o.code then raise exception 'wrong_collection_code';end if;
  acc:=(p_input->>'account')::uuid;
  -- Release only this reservation in this transaction. Failed posting rolls the release back.
  for v in select (value->>'variant_id')::uuid from jsonb_array_elements(o.lines) order by 1 loop
   perform 1 from public.inventory_balances where variant_id=v for update;
  end loop;
  delete from overback_private.pickup_lots where pickup_id=o.id;
  sale:=overback_private.post_pos_sale(gen_random_uuid(),o.region_id,'YER',o.lines,o.quote,acc,p_input->>'amount');
  update overback_private.pickup_orders set state='collected',sale_id=sale,handled_by=actor where id=o.id;
 else
  update overback_private.pickup_orders set state=case when op='cancel' then 'cancelled' else 'ready' end,handled_by=actor where id=o.id;
 end if;
 return jsonb_build_object('id',o.id,'sale',sale);
end $fn$;
revoke all on function overback_private.store_pickup(jsonb) from public,anon,authenticated;
grant execute on function overback_private.store_pickup(jsonb) to authenticated;
create function public.overback_store_pickup(p_input jsonb)
returns jsonb language sql security invoker set search_path='' as $fn$
 select overback_private.store_pickup(p_input)
$fn$;
revoke all on function public.overback_store_pickup(jsonb) from public,anon,authenticated;
grant execute on function public.overback_store_pickup(jsonb) to authenticated;
