-- One transaction. Keep destination identity and previous order snapshots immutable.
-- Only the store owner can activate a new settlement account.
create function overback_private.console_payment_method(p_id uuid, p_fields jsonb, p_before jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  dest public.payment_destinations%rowtype;
  account_id uuid;
  enabled boolean := (p_fields->>'active')::boolean;
  logo text := p_fields->>'logo_path';
  note_text text := coalesce(p_fields->>'instructions','');
begin
  if not overback_private.payment_manager() or not exists (
    select 1 from public.staff_memberships where user_id=auth.uid() and active and role in ('owner','admin')
  ) then raise exception 'payment_permission_denied' using errcode='42501'; end if;
  if jsonb_typeof(p_fields->'active') is distinct from 'boolean' or current_setting('transaction_isolation') <> 'read committed'
    then raise exception 'invalid_payment_method' using errcode='22023'; end if;
  if enabled and logo is null then raise exception 'active_destination_requires_logo' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(994116);
  perform pg_advisory_xact_lock(994115);
  if p_id is null then
    insert into public.payment_destinations(kind,provider,account_number,beneficiary,currency_code,logo_path,instructions,active)
    values(p_fields->>'kind',btrim(p_fields->>'provider'),btrim(p_fields->>'account_number'),
      btrim(p_fields->>'beneficiary'),p_fields->>'currency_code',logo,note_text,false)
    returning * into dest;
  else
    select * into dest from public.payment_destinations where id=p_id for update;
    if not found or jsonb_build_object('active',dest.active,'logo_path',dest.logo_path,'instructions',dest.instructions)
      is distinct from p_before then raise exception 'payment_method_changed' using errcode='40001'; end if;
  end if;
  if enabled then
    if not exists(select 1 from public.currencies c where c.code=dest.currency_code and c.enabled=true)
      then raise exception 'currency_unavailable' using errcode='22023'; end if;
    -- Aliases in other regions must share the original settlement account.
    select l.subaccount_id into account_id from overback_private.finance_destination_links l
      join public.payment_destinations d on d.id=l.destination_id
      where d.kind=dest.kind and d.currency_code=dest.currency_code
        and lower(btrim(d.provider))=lower(btrim(dest.provider))
        and lower(d.account_number)=lower(dest.account_number) limit 1;
    if account_id is null then
      account_id := gen_random_uuid();
      perform overback_private.register_finance_subaccount(account_id,dest.kind,
        dest.provider || ' · ' || right(dest.account_number,4),'account-'||account_id::text,dest.currency_code,null);
    end if;
    perform overback_private.link_finance_destination(dest.id,account_id);
    if overback_private.finance_account_state(account_id)='pending'
      and exists(select 1 from overback_private.opening_postings) then
      perform overback_private.change_finance_account_state(gen_random_uuid(),account_id,'active','تفعيل وسيلة الدفع من إدارة المتجر');
    end if;
  end if;
  update public.payment_destinations set active=enabled,logo_path=logo,instructions=note_text where id=dest.id;
  return dest.id;
end $$;
create function public.overback_console_payment_method(p_id uuid,p_fields jsonb,p_before jsonb)
returns uuid language sql security invoker set search_path='' as $$
  select overback_private.console_payment_method(p_id,p_fields,p_before)
$$;
revoke all on function overback_private.console_payment_method(uuid,jsonb,jsonb),public.overback_console_payment_method(uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function overback_private.console_payment_method(uuid,jsonb,jsonb),public.overback_console_payment_method(uuid,jsonb,jsonb) to authenticated;
