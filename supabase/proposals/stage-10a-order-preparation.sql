-- Stage 10A candidate: preparation and assignment only, no physical dispatch or collection.
alter table public.customer_orders drop constraint customer_orders_status_check;
alter table public.customer_orders add constraint customer_orders_status_check check(status in ('pending_confirmation','confirmed','preparing','ready_for_dispatch','cancelled'));
create table public.delivery_assignments(
 order_id uuid primary key references public.customer_orders(id) on delete restrict,
 courier_id uuid not null references public.staff_memberships(user_id) on delete restrict,
 assigned_by uuid not null,
 assigned_at timestamptz not null default clock_timestamp()
);
create index delivery_assignments_courier on public.delivery_assignments(courier_id,order_id);
alter table public.delivery_assignments enable row level security;
revoke all on public.delivery_assignments from public,anon,authenticated;
grant select on public.delivery_assignments to authenticated;
create policy delivery_assignments_manager_read on public.delivery_assignments for select to authenticated using((select overback_private.order_manager()));
create policy delivery_assignments_courier_read on public.delivery_assignments for select to authenticated using(courier_id=(select auth.uid()) and (select overback_private.checkout_customer()) and exists(select 1 from public.staff_memberships m where m.user_id=(select auth.uid()) and m.active and m.role='courier'));
create table overback_private.delivery_assignment_events(
 id bigint generated always as identity primary key,
 order_id uuid not null references public.customer_orders(id) on delete restrict,
 actor_id uuid not null,
 previous_courier uuid,
 new_courier uuid not null,
 created_at timestamptz not null default clock_timestamp()
);
alter table overback_private.delivery_assignment_events enable row level security;
revoke all on overback_private.delivery_assignment_events from public,anon,authenticated;
revoke all on sequence overback_private.delivery_assignment_events_id_seq from public,anon,authenticated;
create function overback_private.list_couriers()
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.order_manager() then raise exception 'order_access_denied' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(c)) from (select m.user_id,coalesce(p.display_name,u.email) as label from public.staff_memberships m join auth.users u on u.id=m.user_id left join public.customer_profiles p on p.user_id=m.user_id where m.active and m.role='courier' and u.email_confirmed_at is not null and not u.is_anonymous and (u.banned_until is null or u.banned_until<=now()) order by coalesce(p.display_name,u.email),m.user_id limit 500)c),'[]'::jsonb);
end $fn$;
revoke all on function overback_private.list_couriers() from public,anon,authenticated;
grant execute on function overback_private.list_couriers() to authenticated;
create function public.overback_list_couriers()
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.list_couriers() $fn$;
revoke all on function public.overback_list_couriers() from public,anon,authenticated;
grant execute on function public.overback_list_couriers() to authenticated;
create function overback_private.prepare_order(p_order uuid,p_action text,p_courier uuid)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype; previous uuid; next_status text;
begin
 if not overback_private.order_manager() then raise exception 'order_access_denied' using errcode='42501';end if;
 if p_action is null or p_action not in ('prepare','ready','assign') or (p_action='assign')<>(p_courier is not null) then raise exception 'invalid_action' using errcode='22023';end if;
 select * into o from public.customer_orders where id=p_order for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 if o.status not in ('confirmed','preparing','ready_for_dispatch') then raise exception 'invalid_order_state' using errcode='22023';end if;
 if o.payment_method='manual_transfer' and not exists(select 1 from public.order_transfers t where t.order_id=o.id and t.status='verified') then raise exception 'payment_not_verified' using errcode='22023';end if;
 if p_action='assign' then
  if o.status not in ('preparing','ready_for_dispatch') then raise exception 'invalid_order_state' using errcode='22023';end if;
  perform 1 from public.staff_memberships m join auth.users u on u.id=m.user_id where m.user_id=p_courier and m.role='courier' and m.active and u.email_confirmed_at is not null and not u.is_anonymous and (u.banned_until is null or u.banned_until<=now()) for share of m,u;
  if not found then raise exception 'courier_unavailable' using errcode='22023';end if;
  select courier_id into previous from public.delivery_assignments where order_id=o.id;
  if previous is not distinct from p_courier then return o.status;end if;
  insert into public.delivery_assignments(order_id,courier_id,assigned_by) values(o.id,p_courier,auth.uid()) on conflict(order_id) do update set courier_id=excluded.courier_id,assigned_by=excluded.assigned_by,assigned_at=clock_timestamp();
  insert into overback_private.delivery_assignment_events(order_id,actor_id,previous_courier,new_courier) values(o.id,auth.uid(),previous,p_courier);
  return o.status;
 end if;
 next_status:=case p_action when 'prepare' then 'preparing' else 'ready_for_dispatch' end;
 if o.status=next_status then return o.status;end if;
 if (p_action='prepare' and o.status<>'confirmed') or (p_action='ready' and o.status<>'preparing') then raise exception 'invalid_order_state' using errcode='22023';end if;
 update public.customer_orders set status=next_status,updated_at=clock_timestamp() where id=o.id;
 insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(o.id,auth.uid(),o.status,next_status,p_action);
 return next_status;
end $fn$;
revoke all on function overback_private.prepare_order(uuid,text,uuid) from public,anon,authenticated;
grant execute on function overback_private.prepare_order(uuid,text,uuid) to authenticated;
create function public.overback_prepare_order(p_order uuid,p_action text,p_courier uuid default null)
returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.prepare_order(p_order,p_action,p_courier) $fn$;
revoke all on function public.overback_prepare_order(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.overback_prepare_order(uuid,text,uuid) to authenticated;
