-- Local qualification candidate. Private atomic stock + coupon capacity reservation.
-- No public coupon reservation RPC and no discounted order conversion until payment,
-- ledger and refund integration is ready. Existing ordinary checkout stays unchanged.
create table overback_private.coupon_checkout_holds(
 hold_id uuid primary key references overback_private.checkout_holds(id) on delete restrict,
 campaign_id uuid not null references public.promotion_campaigns(id) on delete restrict,
 customer_id uuid not null references auth.users(id) on delete restrict,
 code_snapshot text not null,
 campaign_snapshot jsonb not null check(jsonb_typeof(campaign_snapshot)='object'),
 pricing_snapshot jsonb not null check(jsonb_typeof(pricing_snapshot)='object' and pricing_snapshot->>'simulation_only'='true'),
 created_at timestamptz not null,
 expires_at timestamptz not null check(expires_at>created_at)
);
alter table overback_private.coupon_checkout_holds enable row level security;
revoke all on overback_private.coupon_checkout_holds from public,anon,authenticated;
create index coupon_checkout_campaign_idx on overback_private.coupon_checkout_holds(campaign_id,customer_id,expires_at);
create index coupon_checkout_customer_idx on overback_private.coupon_checkout_holds(customer_id);
create function overback_private.coupon_hold_immutable()
returns trigger language plpgsql security invoker set search_path='' as $fn$
begin raise exception 'coupon_hold_immutable' using errcode='23514';end $fn$;
revoke all on function overback_private.coupon_hold_immutable() from public,anon,authenticated;
create trigger coupon_hold_immutable before update or delete on overback_private.coupon_checkout_holds for each row execute function overback_private.coupon_hold_immutable();

-- Fail closed even if an older client calls the ordinary COD/transfer conversion.
-- This must be replaced by a verified net-price conversion contract, not disabled.
create function overback_private.guard_coupon_order_conversion()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if exists(select 1 from overback_private.coupon_checkout_holds where hold_id=new.hold_id) then
  raise exception 'coupon_order_conversion_not_ready' using errcode='22023';
 end if;
 return new;
end $fn$;
revoke all on function overback_private.guard_coupon_order_conversion() from public,anon,authenticated;
create trigger guard_coupon_order_conversion before insert on public.customer_orders for each row execute function overback_private.guard_coupon_order_conversion();

create function overback_private.reserve_coupon_checkout(p_request uuid,p_address uuid,p_currency text,p_lines jsonb,p_base jsonb,p_code text,p_expected_preview jsonb)
returns jsonb language plpgsql volatile security invoker set search_path='' as $fn$
declare actor uuid:=auth.uid(); h overback_private.checkout_holds%rowtype; old overback_private.coupon_checkout_holds%rowtype;
 c public.promotion_campaigns%rowtype; reserved jsonb; plan jsonb; pricing jsonb; at_time timestamptz; until_at timestamptz;
 total_uses bigint; own_uses bigint;
begin
 if not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'promotion_requires_read_committed' using errcode='25000';end if;
 if p_request is null or p_code is null or p_code !~ '^[A-Z0-9][A-Z0-9_-]{2,31}$'
 or jsonb_typeof(p_expected_preview) is distinct from 'object' or octet_length(p_expected_preview::text)>30000 then raise exception 'invalid_coupon_hold' using errcode='22023';end if;
 -- Match integrated checkout: accounting -> customer -> stock/hold -> campaign.
 -- First transaction's isolated pre-accounting fixtures also use the same mutex.
 perform pg_advisory_xact_lock(994116);
 perform pg_advisory_xact_lock(hashtextextended(actor::text,847201));
 select * into h from overback_private.checkout_holds where user_id=actor and request_id=p_request for update;
 if found then
  select * into old from overback_private.coupon_checkout_holds where hold_id=h.id;
  if not found or old.customer_id<>actor or old.code_snapshot is distinct from p_code
  or h.request_lines is distinct from p_lines or h.quote is distinct from p_base
  or h.quote->>'address_id' is distinct from p_address::text or h.quote->>'currency' is distinct from p_currency
  or old.pricing_snapshot->'preview' is distinct from p_expected_preview then raise exception 'coupon_hold_request_conflict' using errcode='22023';end if;
  return jsonb_build_object('hold_id',h.id,'expires_at',old.expires_at,'quote',h.quote,'pricing',old.pricing_snapshot,
   'active',h.released_at is null and h.converted_at is null and h.expires_at>clock_timestamp() and old.expires_at>clock_timestamp());
 end if;
 -- Authoritative existing reserve validates fresh price, address, stock, quantity.
 -- All later errors roll back the entire reservation and its stock allocations.
 reserved:=overback_private.reserve_checkout(p_request,p_address,p_currency,p_lines,p_base);
 select * into strict h from overback_private.checkout_holds where id=(reserved->>'hold_id')::uuid for update;
 select * into c from public.promotion_campaigns where code=p_code and preview_enabled and not archived for update;
 if not found then raise exception 'coupon_unavailable' using errcode='22023';end if;
 at_time:=clock_timestamp();
 if h.expires_at<=at_time or c.starts_at>at_time or c.ends_at<=at_time then raise exception 'coupon_unavailable' using errcode='22023';end if;
 plan:=overback_private.plan_promotion(c.id,h.quote,p_code,at_time);
 if plan is distinct from p_expected_preview then raise exception 'coupon_quote_changed' using errcode='22023';end if;
 pricing:=overback_private.discounted_order_pricing(c.id,h.quote,p_code,at_time)||jsonb_build_object('preview',plan);
 until_at:=least(h.expires_at,c.ends_at);
 -- The campaign row lock serializes every coupon reservation. Converted records
 -- count permanently, even after cancellation or expiry; conversion is blocked
 -- at this stage, but the cap query already fails closed for future conversions.
 select count(*),count(*) filter(where ch.customer_id=actor) into total_uses,own_uses
 from overback_private.coupon_checkout_holds ch join overback_private.checkout_holds held on held.id=ch.hold_id
 where ch.campaign_id=c.id and (held.converted_at is not null or (held.released_at is null and held.expires_at>at_time and ch.expires_at>at_time));
 if (c.max_uses is not null and total_uses>=c.max_uses) or (c.max_per_customer is not null and own_uses>=c.max_per_customer) then raise exception 'coupon_capacity_exhausted' using errcode='22023';end if;
 update overback_private.checkout_holds set expires_at=until_at where id=h.id;
 insert into overback_private.coupon_checkout_holds(hold_id,campaign_id,customer_id,code_snapshot,campaign_snapshot,pricing_snapshot,created_at,expires_at)
 values(h.id,c.id,actor,p_code,to_jsonb(c),pricing,at_time,until_at);
 return jsonb_build_object('hold_id',h.id,'expires_at',until_at,'quote',h.quote,'pricing',pricing,'active',true);
end $fn$;
revoke all on function overback_private.reserve_coupon_checkout(uuid,uuid,text,jsonb,jsonb,text,jsonb) from public,anon,authenticated;
