-- 11D2B: expose only the qualified owner activation; database checks remain authoritative.
create function overback_private.owner_enable_accounting(p_proposal uuid)
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
begin
 if not overback_private.payment_manager() or not exists(select 1 from public.staff_memberships where user_id=auth.uid() and active and role='owner') then raise exception 'owner_required' using errcode='42501';end if;
 return overback_private.enable_accounting(p_proposal);
end $fn$;
revoke all on function overback_private.owner_enable_accounting(uuid) from public,anon,authenticated;
grant execute on function overback_private.owner_enable_accounting(uuid) to authenticated;
create function public.overback_enable_accounting(p_proposal uuid)
returns boolean language sql volatile security invoker set search_path='' as $fn$ select overback_private.owner_enable_accounting(p_proposal) $fn$;
revoke all on function public.overback_enable_accounting(uuid) from public,anon,authenticated;
grant execute on function public.overback_enable_accounting(uuid) to authenticated;
