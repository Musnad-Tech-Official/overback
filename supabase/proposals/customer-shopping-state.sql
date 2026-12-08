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
