-- Stage 14I proposal: non-monetary referral attribution, never wallet/points/cashback.
-- No automatic discount, payout, or change to an order or ledger.
create table overback_private.referral_codes(
 user_id uuid primary key references auth.users(id) on delete cascade,
 code text not null unique check(code ~ '^[A-F0-9]{32}$'),
 created_at timestamptz not null default now()
);
create table overback_private.referral_claims(
 referred_id uuid primary key references auth.users(id) on delete cascade,
 referrer_id uuid not null references overback_private.referral_codes(user_id) on delete cascade,
 created_at timestamptz not null default now(),
 check(referred_id<>referrer_id)
);
create index referral_claims_referrer on overback_private.referral_claims(referrer_id);
alter table overback_private.referral_codes enable row level security;
alter table overback_private.referral_claims enable row level security;
revoke all on overback_private.referral_codes,overback_private.referral_claims from public,anon,authenticated;

create function overback_private.customer_referral(p_actor uuid,p_action text,p_code text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); inviter uuid; prior uuid; normalized text; own_code text; eligible boolean;
begin
 if p_actor is distinct from actor or not overback_private.checkout_customer() then
  raise exception 'referral_access_denied' using errcode='42501';
 end if;
 if p_action is null or p_action not in ('state','create','claim') then
  raise exception 'invalid_referral_action' using errcode='22023';
 end if;
 if p_action<>'state' then
  -- Same per-customer lock used by normal and coupon order conversion.
  perform pg_advisory_xact_lock(hashtextextended(actor::text,847201));
 end if;
 if p_action='create' then
  insert into overback_private.referral_codes(user_id,code)
  values(actor,upper(replace(gen_random_uuid()::text,'-',''))) on conflict(user_id) do nothing;
 elsif p_action='claim' then
  if p_code is null or char_length(p_code)>64 then raise exception 'referral_code_unavailable' using errcode='22023';end if;
  normalized:=upper(btrim(p_code));
  if normalized !~ '^[A-F0-9]{32}$' then raise exception 'referral_code_unavailable' using errcode='22023';end if;
  select user_id into inviter from overback_private.referral_codes where code=normalized;
  if inviter is null or inviter=actor then raise exception 'referral_code_unavailable' using errcode='22023';end if;
  select referrer_id into prior from overback_private.referral_claims where referred_id=actor;
  if prior is not null then
   if prior<>inviter then raise exception 'referral_already_claimed' using errcode='22023';end if;
  else
   if exists(select 1 from public.customer_orders where customer_id=actor) then
    raise exception 'referral_first_order_required' using errcode='22023';
   end if;
   insert into overback_private.referral_claims(referred_id,referrer_id) values(actor,inviter);
  end if;
 end if;
 select code into own_code from overback_private.referral_codes where user_id=actor;
 select exists(select 1 from overback_private.referral_claims where referred_id=actor) into eligible;
 return jsonb_build_object(
  'code',own_code,'referred',eligible,
  'can_claim',not eligible and not exists(select 1 from public.customer_orders where customer_id=actor),
  'invited_count',(select count(*) from overback_private.referral_claims where referrer_id=actor),
  'delivered_count',(select count(*) from overback_private.referral_claims r where r.referrer_id=actor
    and exists(select 1 from public.customer_orders o where o.customer_id=r.referred_id and o.status='delivered'))
 );
end $fn$;
revoke all on function overback_private.customer_referral(uuid,text,text) from public,anon,authenticated;
grant execute on function overback_private.customer_referral(uuid,text,text) to authenticated;
create function public.overback_customer_referral(p_actor uuid,p_action text,p_code text default null)
returns jsonb language sql security invoker set search_path='' as $fn$
 select overback_private.customer_referral(p_actor,p_action,p_code)
$fn$;
revoke all on function public.overback_customer_referral(uuid,text,text) from public,anon,authenticated;
grant execute on function public.overback_customer_referral(uuid,text,text) to authenticated;

-- Aggregate only. No referrer/referred identity, contact or order details.
create function overback_private.referral_summary()
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.catalog_manager() then raise exception 'referral_access_denied' using errcode='42501';end if;
 return jsonb_build_object(
  'codes',(select count(*) from overback_private.referral_codes),
  'claims',(select count(*) from overback_private.referral_claims),
  'delivered_customers',(select count(*) from overback_private.referral_claims r
   where exists(select 1 from public.customer_orders o where o.customer_id=r.referred_id and o.status='delivered'))
 );
end $fn$;
revoke all on function overback_private.referral_summary() from public,anon,authenticated;
grant execute on function overback_private.referral_summary() to authenticated;
create function public.overback_referral_summary()
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select overback_private.referral_summary()
$fn$;
revoke all on function public.overback_referral_summary() from public,anon,authenticated;
grant execute on function public.overback_referral_summary() to authenticated;
