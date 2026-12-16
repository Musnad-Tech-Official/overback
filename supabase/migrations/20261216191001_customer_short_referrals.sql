-- Candidate: preserve the original 32-character code and legacy RPC for older apps.
alter table overback_private.referral_codes add column short_code text unique check(short_code ~ '^[A-F0-9]{8}$');
create function overback_private.customer_referral_v2(p_actor uuid,p_action text,p_code text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); result jsonb; normalized text; legacy text; alias_code text; i integer;
begin
 if actor is null or p_actor is distinct from actor or not overback_private.checkout_customer() then
  raise exception 'referral_access_denied' using errcode='42501';
 end if;
 if p_action is null or p_action not in ('state','create','claim') then
  raise exception 'invalid_referral_action' using errcode='22023';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,847201));
 if p_action='claim' then
  normalized:=upper(btrim(p_code));
  if normalized ~ '^[A-F0-9]{8}$' then
   select code into legacy from overback_private.referral_codes where short_code=normalized;
   if legacy is null then raise exception 'referral_code_unavailable' using errcode='22023'; end if;
  else legacy:=p_code; end if;
 end if;
 result:=overback_private.customer_referral(p_actor,p_action,legacy);
 if result->>'code' is null then return result; end if;
 select short_code into alias_code from overback_private.referral_codes where user_id=actor;
 if alias_code is null then
  for i in 1..32 loop
   begin
    update overback_private.referral_codes set short_code=upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)) where user_id=actor and short_code is null returning short_code into alias_code;
    if alias_code is not null then exit; end if;
   exception when unique_violation then null;
   end;
  end loop;
  if alias_code is null then raise exception 'referral_alias_unavailable';end if;
 end if;
 return jsonb_set(result,'{code}',to_jsonb(alias_code));
end $fn$;
revoke all on function overback_private.customer_referral_v2(uuid,text,text) from public,anon,authenticated;
grant execute on function overback_private.customer_referral_v2(uuid,text,text) to authenticated;
create function public.overback_customer_referral_v2(p_actor uuid,p_action text,p_code text default null)
returns jsonb language sql security invoker set search_path='' as $fn$
 select overback_private.customer_referral_v2(p_actor,p_action,p_code)
$fn$;
revoke all on function public.overback_customer_referral_v2(uuid,text,text) from public,anon,authenticated;
grant execute on function public.overback_customer_referral_v2(uuid,text,text) to authenticated;
