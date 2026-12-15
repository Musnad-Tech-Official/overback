-- Candidate: explicit live approval, independent of preview approval.
-- Existing accounting cutover and all stock/payment/return guards remain authoritative.
create table overback_private.coupon_live_approvals(
 campaign_id uuid primary key references public.promotion_campaigns(id) on delete restrict,
 campaign_snapshot jsonb not null,approved_by uuid not null references auth.users(id),approved_at timestamptz not null
);
alter table overback_private.coupon_live_approvals enable row level security;
revoke all on overback_private.coupon_live_approvals from public,anon,authenticated;
create function overback_private.coupon_live_active(p_campaign uuid)
returns boolean language sql stable security invoker set search_path='' as $fn$
 select exists(select 1 from overback_private.coupon_live_approvals a join public.promotion_campaigns c on c.id=a.campaign_id where c.id=p_campaign and c.preview_enabled and not c.archived and a.campaign_snapshot=to_jsonb(c))
$fn$;
revoke all on function overback_private.coupon_live_active(uuid) from public,anon,authenticated;
create function overback_private.set_coupon_live(p_campaign uuid,p_enabled boolean,p_expected jsonb)
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
declare c public.promotion_campaigns%rowtype;
begin
 if not overback_private.catalog_manager() then raise exception 'promotion_access_denied' using errcode='42501';end if;
 if p_enabled is null or p_campaign is null or jsonb_typeof(p_expected) is distinct from 'object' or octet_length(p_expected::text)>10000 then raise exception 'invalid_campaign' using errcode='22023';end if;
 if p_enabled then perform overback_private.require_commercial_accounting();end if;
 select * into c from public.promotion_campaigns where id=p_campaign for update;
 if not found or to_jsonb(c) is distinct from p_expected then raise exception 'campaign_changed' using errcode='40001';end if;
 if p_enabled then
  if c.archived or not c.preview_enabled or c.code is null or c.ends_at<=clock_timestamp() then raise exception 'campaign_unavailable' using errcode='22023';end if;
  insert into overback_private.coupon_live_approvals(campaign_id,campaign_snapshot,approved_by,approved_at) values(c.id,to_jsonb(c),auth.uid(),clock_timestamp())
  on conflict(campaign_id) do update set campaign_snapshot=excluded.campaign_snapshot,approved_by=excluded.approved_by,approved_at=excluded.approved_at;
 else delete from overback_private.coupon_live_approvals where campaign_id=c.id;
 end if;
 return p_enabled;
end $fn$;
create function overback_private.coupon_live_ids(p_ids uuid[])
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.catalog_manager() then raise exception 'promotion_access_denied' using errcode='42501';end if;
 if p_ids is null or cardinality(p_ids)>31 or array_position(p_ids,null) is not null then raise exception 'invalid_campaign' using errcode='22023';end if;
 return coalesce((select jsonb_agg(c.id order by c.id) from public.promotion_campaigns c where c.id=any(p_ids) and overback_private.coupon_live_active(c.id)),'[]'::jsonb);
end $fn$;
-- Customer quote is only offered if the exact current approved campaign has a
-- representable positive net unit price; unsupported rounding never creates a hold.
create function overback_private.live_coupon_quote(p_user uuid,p_address uuid,p_currency text,p_lines jsonb,p_code text)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare r jsonb;p jsonb;c uuid;q jsonb;at_time timestamptz:=statement_timestamp();
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 if not overback_private.customer_checkout_ready() then raise exception 'checkout_unavailable' using errcode='22023';end if;
 r:=overback_private.checkout_coupon_preview(p_address,p_currency,p_lines,p_code);
 c:=(r->'preview'->>'campaign_id')::uuid;
 if not overback_private.coupon_live_active(c) then raise exception 'coupon_unavailable' using errcode='22023';end if;
 p:=overback_private.discounted_order_pricing(c,r->'base_quote',p_code,at_time);
 q:=overback_private.coupon_net_quote(r->'base_quote',p);
 return r||jsonb_build_object('net_quote',q);
end $fn$;
create function overback_private.live_coupon_hold_view(p_hold uuid)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select jsonb_build_object('hold_id',h.id,'expires_at',h.expires_at,'quote',case when c.hold_id is null then h.quote else overback_private.coupon_net_quote(h.quote,c.pricing_snapshot) end,
 'active',h.released_at is null and h.converted_at is null and h.expires_at>statement_timestamp(),
 'coupon',case when c.hold_id is null then null else jsonb_build_object('code',c.code_snapshot,'base_quote',h.quote) end)
 from overback_private.checkout_holds h left join overback_private.coupon_checkout_holds c on c.hold_id=h.id where h.id=p_hold
$fn$;
revoke all on function overback_private.live_coupon_hold_view(uuid) from public,anon,authenticated;
create function overback_private.reserve_live_coupon(p_user uuid,p_request uuid,p_address uuid,p_currency text,p_lines jsonb,p_base jsonb,p_code text,p_preview jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $fn$
declare r jsonb; h uuid;c uuid;prior uuid;
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 perform overback_private.require_commercial_accounting();
 perform pg_advisory_xact_lock(994116);
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,847201));
 select id into prior from overback_private.checkout_holds where user_id=p_user and request_id=p_request;
 r:=overback_private.reserve_coupon_checkout(p_request,p_address,p_currency,p_lines,p_base,p_code,p_preview);
 h:=(r->>'hold_id')::uuid;
 select campaign_id into strict c from overback_private.coupon_checkout_holds where hold_id=h;
 -- reserve_coupon_checkout holds campaign lock for new reservations.
 -- Existing exact retry may recover a hold after staff stops new reservations.
 if prior is null and not overback_private.coupon_live_active(c) then raise exception 'coupon_unavailable' using errcode='22023';end if;
 return overback_private.live_coupon_hold_view(h);
end $fn$;
create function overback_private.active_checkout_v2(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare h uuid;
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 select id into h from overback_private.checkout_holds where user_id=p_user and released_at is null and converted_at is null and expires_at>statement_timestamp() order by created_at desc limit 1;
 return overback_private.live_coupon_hold_view(h);
end $fn$;
create function overback_private.place_live_coupon_order(p_user uuid,p_hold uuid,p_destination uuid,p_expected_net jsonb)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare v jsonb;
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 if not exists(select 1 from overback_private.coupon_checkout_holds where hold_id=p_hold and customer_id=p_user) then raise exception 'coupon_hold_unavailable' using errcode='42501';end if;
 v:=overback_private.live_coupon_hold_view(p_hold);
 if v->'quote' is distinct from p_expected_net then raise exception 'coupon_quote_changed' using errcode='22023';end if;
 return overback_private.place_coupon_order(p_hold,p_destination);
end $fn$;
create function public.overback_set_coupon_live(p_campaign uuid,p_enabled boolean,p_expected jsonb) returns boolean language sql volatile security invoker set search_path='' as $fn$ select overback_private.set_coupon_live(p_campaign,p_enabled,p_expected) $fn$;
create function public.overback_coupon_live_ids(p_ids uuid[]) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.coupon_live_ids(p_ids) $fn$;
create function public.overback_live_coupon_quote(p_user uuid,p_address uuid,p_currency text,p_lines jsonb,p_code text) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.live_coupon_quote(p_user,p_address,p_currency,p_lines,p_code) $fn$;
create function public.overback_reserve_live_coupon(p_user uuid,p_request uuid,p_address uuid,p_currency text,p_lines jsonb,p_base jsonb,p_code text,p_preview jsonb) returns jsonb language sql volatile security invoker set search_path='' as $fn$ select overback_private.reserve_live_coupon(p_user,p_request,p_address,p_currency,p_lines,p_base,p_code,p_preview) $fn$;
create function public.overback_active_checkout_v2(p_user uuid) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.active_checkout_v2(p_user) $fn$;
create function public.overback_place_live_coupon_order(p_user uuid,p_hold uuid,p_destination uuid,p_expected_net jsonb) returns uuid language sql volatile security invoker set search_path='' as $fn$ select overback_private.place_live_coupon_order(p_user,p_hold,p_destination,p_expected_net) $fn$;
revoke all on function overback_private.set_coupon_live(uuid,boolean,jsonb),overback_private.coupon_live_ids(uuid[]),overback_private.live_coupon_quote(uuid,uuid,text,jsonb,text),overback_private.reserve_live_coupon(uuid,uuid,uuid,text,jsonb,jsonb,text,jsonb),overback_private.active_checkout_v2(uuid),overback_private.place_live_coupon_order(uuid,uuid,uuid,jsonb),public.overback_set_coupon_live(uuid,boolean,jsonb),public.overback_coupon_live_ids(uuid[]),public.overback_live_coupon_quote(uuid,uuid,text,jsonb,text),public.overback_reserve_live_coupon(uuid,uuid,uuid,text,jsonb,jsonb,text,jsonb),public.overback_active_checkout_v2(uuid),public.overback_place_live_coupon_order(uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function overback_private.set_coupon_live(uuid,boolean,jsonb),overback_private.coupon_live_ids(uuid[]),overback_private.live_coupon_quote(uuid,uuid,text,jsonb,text),overback_private.reserve_live_coupon(uuid,uuid,uuid,text,jsonb,jsonb,text,jsonb),overback_private.active_checkout_v2(uuid),overback_private.place_live_coupon_order(uuid,uuid,uuid,jsonb),public.overback_set_coupon_live(uuid,boolean,jsonb),public.overback_coupon_live_ids(uuid[]),public.overback_live_coupon_quote(uuid,uuid,text,jsonb,text),public.overback_reserve_live_coupon(uuid,uuid,uuid,text,jsonb,jsonb,text,jsonb),public.overback_active_checkout_v2(uuid),public.overback_place_live_coupon_order(uuid,uuid,uuid,jsonb) to authenticated;
