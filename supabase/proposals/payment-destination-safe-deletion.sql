-- Functional closure: permanently remove only an inactive, unused payment destination.
-- No direct DELETE grant, no cascade, no change to posted accounting or receipt objects.
-- Candidate: qualify in disposable PostgreSQL before hosted installation.
create table overback_private.payment_destination_deletions(
 destination_id uuid primary key,
 actor_id uuid not null,
 deleted_at timestamptz not null default clock_timestamp()
);
alter table overback_private.payment_destination_deletions enable row level security;
revoke all on overback_private.payment_destination_deletions from public,anon,authenticated;
create function overback_private.delete_unused_payment_destination(p_destination uuid)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare current_active boolean;
begin
 if not overback_private.payment_manager() then raise exception 'payment_permission_denied' using errcode='42501';end if;
 if p_destination is null or current_setting('transaction_isolation')<>'read committed' then raise exception 'invalid_destination_request' using errcode='22023';end if;
 -- Same order as finance_destination_edit_lock; serialize with checkout and account linking.
 perform pg_advisory_xact_lock(994116);
 perform pg_advisory_xact_lock(994115);
 select active into current_active from public.payment_destinations where id=p_destination for update;
 if not found then
  if exists(select 1 from overback_private.payment_destination_deletions where destination_id=p_destination) then return 'deleted';end if;
  return 'missing';
 end if;
 if current_active then return 'active';end if;
 if exists(select 1 from public.order_transfers where destination_id=p_destination) or exists(select 1 from overback_private.finance_destination_links where destination_id=p_destination) then return 'referenced';end if;
 -- FK RESTRICT remains authoritative even if a new concurrent reference is introduced.
 begin
  delete from public.payment_destinations where id=p_destination and not active;
  if not found then return 'missing';end if;
  insert into overback_private.payment_destination_deletions(destination_id,actor_id) values(p_destination,auth.uid());
 exception when foreign_key_violation then return 'referenced';
 end;
 return 'deleted';
end $fn$;
create function public.overback_delete_unused_payment_destination(p_destination uuid)
returns text language sql volatile security invoker set search_path='' as $fn$
 select overback_private.delete_unused_payment_destination(p_destination)
$fn$;
revoke all on function overback_private.delete_unused_payment_destination(uuid),public.overback_delete_unused_payment_destination(uuid) from public,anon,authenticated;
grant execute on function overback_private.delete_unused_payment_destination(uuid),public.overback_delete_unused_payment_destination(uuid) to authenticated;
