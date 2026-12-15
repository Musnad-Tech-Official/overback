-- Candidate only. No direct table access; use existing verified-session guard.
-- Revision compare-and-swap is atomic. A stale snapshot NEVER overwrites a newer one.
create table overback_private.customer_shopping_state(
 user_id uuid primary key references auth.users(id) on delete cascade,
 revision uuid not null,
 cart jsonb not null check(jsonb_typeof(cart)='array' and jsonb_array_length(cart)<=30),
 favorites jsonb not null check(jsonb_typeof(favorites)='array' and jsonb_array_length(favorites)<=100),
 updated_at timestamptz not null default clock_timestamp()
);
alter table overback_private.customer_shopping_state enable row level security;
revoke all on overback_private.customer_shopping_state from public,anon,authenticated;

create function overback_private.shopping_state(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); row_state overback_private.customer_shopping_state%rowtype;
begin
 if actor is distinct from p_user or not overback_private.checkout_customer() then raise exception 'shopping_access_denied' using errcode='42501';end if;
 select * into row_state from overback_private.customer_shopping_state where user_id=actor;
 return jsonb_build_object('revision',row_state.revision,'cart',coalesce(row_state.cart,'[]'::jsonb),'favorites',coalesce(row_state.favorites,'[]'::jsonb));
end $fn$;

create function overback_private.save_shopping_state(p_user uuid,p_expected uuid,p_operation uuid,p_cart jsonb,p_favorites jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); current_state overback_private.customer_shopping_state%rowtype; item jsonb; id text; normalized_cart jsonb:='[]'; normalized_favorites jsonb:='[]'; ids uuid[]:='{}'; qty numeric;
begin
 if actor is distinct from p_user or not overback_private.checkout_customer() then raise exception 'shopping_access_denied' using errcode='42501';end if;
 if p_operation is null or p_operation is not distinct from p_expected or jsonb_typeof(p_cart) is distinct from 'array' or jsonb_typeof(p_favorites) is distinct from 'array' then raise exception 'invalid_shopping_state' using errcode='22023';end if;
 if jsonb_array_length(p_cart)>30 or jsonb_array_length(p_favorites)>100 or pg_column_size(p_cart)>8192 or pg_column_size(p_favorites)>8192 then raise exception 'shopping_limit' using errcode='22023';end if;
 for item in select value from jsonb_array_elements(p_cart) loop
  if jsonb_typeof(item) is distinct from 'object' then raise exception 'invalid_cart_line' using errcode='22023';end if;
  if (item-'variantId'-'quantity')<>'{}'::jsonb or jsonb_typeof(item->'variantId') is distinct from 'string' or jsonb_typeof(item->'quantity') is distinct from 'number' then raise exception 'invalid_cart_line' using errcode='22023';end if;
  id:=lower(item->>'variantId');qty:=(item->>'quantity')::numeric;
  if id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or qty<>trunc(qty) or qty not between 1 and 99 then raise exception 'invalid_cart_line' using errcode='22023';end if;
  if id::uuid=any(ids) then raise exception 'duplicate_cart_line' using errcode='22023';end if;
  ids:=array_append(ids,id::uuid);normalized_cart:=normalized_cart||jsonb_build_array(jsonb_build_object('variantId',id,'quantity',qty::integer));
 end loop;
 ids:='{}';
 for item in select value from jsonb_array_elements(p_favorites) loop
  if jsonb_typeof(item) is distinct from 'string' then raise exception 'invalid_favorite' using errcode='22023';end if;
  id:=lower(item#>>'{}');
  if id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'invalid_favorite' using errcode='22023';end if;
  if id::uuid=any(ids) then raise exception 'duplicate_favorite' using errcode='22023';end if;
  ids:=array_append(ids,id::uuid);normalized_favorites:=normalized_favorites||jsonb_build_array(id);
 end loop;
 -- Validate identity, not prices/availability: stale saved variants remain removable.
 -- Checkout still validates every variant and quantity independently.
 perform pg_advisory_xact_lock(hashtextextended(actor::text,847202));
 select * into current_state from overback_private.customer_shopping_state where user_id=actor for update;
 if current_state.revision=p_operation then
  if current_state.cart<>normalized_cart or current_state.favorites<>normalized_favorites then raise exception 'shopping_operation_reused' using errcode='22023';end if;
  return jsonb_build_object('status','applied','state',jsonb_build_object('revision',current_state.revision,'cart',coalesce(current_state.cart,'[]'::jsonb),'favorites',coalesce(current_state.favorites,'[]'::jsonb)));
 end if;
 if current_state.revision is distinct from p_expected then
  return jsonb_build_object('status','conflict','state',jsonb_build_object('revision',current_state.revision,'cart',coalesce(current_state.cart,'[]'::jsonb),'favorites',coalesce(current_state.favorites,'[]'::jsonb)));
 end if;
 insert into overback_private.customer_shopping_state(user_id,revision,cart,favorites)
 values(actor,p_operation,normalized_cart,normalized_favorites)
 on conflict(user_id) do update set revision=excluded.revision,cart=excluded.cart,favorites=excluded.favorites,updated_at=clock_timestamp();
 -- Return the exact just-written snapshot (no stable-function snapshot ambiguity).
 return jsonb_build_object('status','applied','state',jsonb_build_object('revision',p_operation,'cart',normalized_cart,'favorites',normalized_favorites));
end $fn$;
revoke all on function overback_private.shopping_state(uuid),overback_private.save_shopping_state(uuid,uuid,uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function overback_private.shopping_state(uuid),overback_private.save_shopping_state(uuid,uuid,uuid,jsonb,jsonb) to authenticated;

create function public.overback_shopping_state(p_user uuid) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.shopping_state(p_user) $fn$;
create function public.overback_save_shopping_state(p_user uuid,p_expected uuid,p_operation uuid,p_cart jsonb,p_favorites jsonb) returns jsonb language sql volatile security invoker set search_path='' as $fn$ select overback_private.save_shopping_state(p_user,p_expected,p_operation,p_cart,p_favorites) $fn$;
revoke all on function public.overback_shopping_state(uuid),public.overback_save_shopping_state(uuid,uuid,uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.overback_shopping_state(uuid),public.overback_save_shopping_state(uuid,uuid,uuid,jsonb,jsonb) to authenticated;


-- Candidate, not applied. Preserve existing RLS and column grants.
-- A saved-address edit replaces the active record atomically, retaining historical IDs.
create function public.overback_replace_customer_address(p_address uuid,p_area uuid,p_recipient text,p_phone text,p_details text)
returns uuid language plpgsql volatile security invoker set search_path='' as $fn$
declare actor uuid:=auth.uid(); replacement uuid;
begin
 if actor is null or not overback_private.checkout_customer() then raise exception 'address_access_denied' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text,847201));
 if public.overback_active_checkout() is not null then raise exception 'active_checkout_exists' using errcode='22023';end if;
 if not exists(select 1 from public.customer_addresses d where d.id=p_address and d.user_id=actor and d.active) then raise exception 'address_unavailable' using errcode='22023';end if;
 -- INSERT policy checks enabled area and region; all table constraints remain in force.
 update public.customer_addresses set active=false where id=p_address and user_id=actor and active;
 if not found then raise exception 'address_unavailable' using errcode='22023';end if;
 insert into public.customer_addresses(area_id,recipient,phone,details)
 values(p_area,btrim(p_recipient),btrim(p_phone),btrim(p_details)) returning id into replacement;
 perform overback_private.move_address_default(actor,p_address,replacement);
 return replacement;
end $fn$;
revoke all on function public.overback_replace_customer_address(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.overback_replace_customer_address(uuid,uuid,text,text,text) to authenticated;

-- A preference per region; no mutable address data is used for past orders.
create table overback_private.customer_address_defaults(
 user_id uuid not null references auth.users(id) on delete cascade,
 region_id uuid not null references public.pricing_regions(id) on delete cascade,
 address_id uuid not null references public.customer_addresses(id) on delete cascade,
 primary key(user_id,region_id)
);
alter table overback_private.customer_address_defaults enable row level security;
revoke all on overback_private.customer_address_defaults from public,anon,authenticated;
create function overback_private.customer_default_address(p_user uuid,p_region uuid)
returns uuid language plpgsql stable security definer set search_path='' as $fn$
declare result uuid;
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'address_access_denied' using errcode='42501';end if;
 select d.address_id into result from overback_private.customer_address_defaults d
 join public.customer_addresses a on a.id=d.address_id and a.user_id=d.user_id and a.active
 join public.delivery_areas ar on ar.id=a.area_id and ar.active and ar.region_id=d.region_id
 join public.pricing_regions r on r.id=ar.region_id and r.active
 where d.user_id=p_user and d.region_id=p_region;
 return result;
end $fn$;
create function overback_private.set_customer_default_address(p_user uuid,p_region uuid,p_address uuid)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'address_access_denied' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,847201));
 if not exists(select 1 from public.customer_addresses a join public.delivery_areas ar on ar.id=a.area_id join public.pricing_regions r on r.id=ar.region_id where a.id=p_address and a.user_id=p_user and a.active and ar.active and r.active and r.id=p_region) then raise exception 'address_unavailable' using errcode='22023';end if;
 insert into overback_private.customer_address_defaults(user_id,region_id,address_id) values(p_user,p_region,p_address)
 on conflict(user_id,region_id) do update set address_id=excluded.address_id;
 return p_address;
end $fn$;
create function public.overback_customer_default_address(p_user uuid,p_region uuid)
returns uuid language sql stable security invoker set search_path='' as $fn$ select overback_private.customer_default_address(p_user,p_region) $fn$;
create function public.overback_set_customer_default_address(p_user uuid,p_region uuid,p_address uuid)
returns uuid language sql volatile security invoker set search_path='' as $fn$ select overback_private.set_customer_default_address(p_user,p_region,p_address) $fn$;
revoke all on function overback_private.customer_default_address(uuid,uuid),overback_private.set_customer_default_address(uuid,uuid,uuid),public.overback_customer_default_address(uuid,uuid),public.overback_set_customer_default_address(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function overback_private.customer_default_address(uuid,uuid),overback_private.set_customer_default_address(uuid,uuid,uuid),public.overback_customer_default_address(uuid,uuid),public.overback_set_customer_default_address(uuid,uuid,uuid) to authenticated;
-- A replacement in the same region preserves its default atomically. The helper
-- independently checks ownership and region; it cannot alter another customer's preference.
create function overback_private.move_address_default(p_user uuid,p_old uuid,p_new uuid)
returns void language plpgsql volatile security definer set search_path='' as $fn$
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'address_access_denied' using errcode='42501';end if;
 if not exists(select 1 from public.customer_addresses a where a.id=p_old and a.user_id=p_user and not a.active) then raise exception 'address_unavailable' using errcode='22023';end if;
 update overback_private.customer_address_defaults d set address_id=p_new
 where d.user_id=p_user and d.address_id=p_old and exists(select 1 from public.customer_addresses a join public.delivery_areas ar on ar.id=a.area_id where a.id=p_new and a.user_id=p_user and a.active and ar.region_id=d.region_id);
end $fn$;
revoke all on function overback_private.move_address_default(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function overback_private.move_address_default(uuid,uuid,uuid) to authenticated;


-- Customer inbox controls. Hide an event for its owner only; never delete an order/support event.
alter table overback_private.customer_notification_reads add column hidden_at timestamptz;
create or replace function overback_private.notification_inbox(p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare rows jsonb; actor uuid:=auth.uid();
begin
 if not overback_private.checkout_customer() then raise exception 'notification_access_denied' using errcode='42501';end if;
 if p_page is null or p_page not between 0 and 1000 then raise exception 'invalid_notification_page' using errcode='22023';end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc,q.event_key desc),'[]'::jsonb) into rows from (
  select e.*,r.event_key is not null as is_read from (
   select 'order:'||e.id::text event_key,'order'::text kind,o.id target_id,e.new_status status,e.created_at
   from public.customer_orders o join overback_private.order_events e on e.order_id=o.id
   where o.customer_id=actor and e.created_at>=statement_timestamp()-interval '90 days'
   union all
   select 'support:'||m.id::text,'support',t.id,'reply',m.created_at
   from overback_private.support_tickets t join overback_private.support_messages m on m.ticket_id=t.id
   where t.customer_id=actor and m.sender='staff' and m.created_at>=statement_timestamp()-interval '90 days'
  )e left join overback_private.customer_notification_reads r on r.customer_id=actor and r.event_key=e.event_key
  where r.hidden_at is null
  order by e.created_at desc,e.event_key desc limit 21 offset p_page*20
 )q;
 return rows;
end $fn$;

create function overback_private.hide_notification(p_user uuid,p_key text)
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'notification_access_denied' using errcode='42501';end if;
 -- Existing read guard verifies the key against the owner's real, recent event.
 perform overback_private.read_notification(p_key);
 update overback_private.customer_notification_reads set hidden_at=coalesce(hidden_at,clock_timestamp()) where customer_id=p_user and event_key=p_key;
 return true;
end $fn$;
create function overback_private.read_all_notifications(p_user uuid)
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'notification_access_denied' using errcode='42501';end if;
 insert into overback_private.customer_notification_reads(customer_id,event_key)
 select p_user,e.event_key from (
  select 'order:'||e.id::text event_key from public.customer_orders o join overback_private.order_events e on e.order_id=o.id
   where o.customer_id=p_user and e.created_at>=statement_timestamp()-interval '90 days'
  union all
  select 'support:'||m.id::text from overback_private.support_tickets t join overback_private.support_messages m on m.ticket_id=t.id
   where t.customer_id=p_user and m.sender='staff' and m.created_at>=statement_timestamp()-interval '90 days'
 ) e on conflict(customer_id,event_key) do nothing;
 return true;
end $fn$;
create function public.overback_hide_notification(p_user uuid,p_key text)
returns boolean language sql volatile security invoker set search_path='' as $fn$ select overback_private.hide_notification(p_user,p_key) $fn$;
create function public.overback_read_all_notifications(p_user uuid)
returns boolean language sql volatile security invoker set search_path='' as $fn$ select overback_private.read_all_notifications(p_user) $fn$;
revoke all on function overback_private.hide_notification(uuid,text),overback_private.read_all_notifications(uuid),public.overback_hide_notification(uuid,text),public.overback_read_all_notifications(uuid) from public,anon,authenticated;
grant execute on function overback_private.hide_notification(uuid,text),overback_private.read_all_notifications(uuid),public.overback_hide_notification(uuid,text),public.overback_read_all_notifications(uuid) to authenticated;
