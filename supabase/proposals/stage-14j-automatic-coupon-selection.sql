-- Opt-in automatic selection of an existing approved coded campaign.
-- Does not stack discounts or change the existing reservation/conversion contract.
alter table public.promotion_campaigns add column automatic_apply boolean not null default false;
alter table public.promotion_campaigns add constraint promotion_automatic_requires_code check(not automatic_apply or code is not null);
grant insert(automatic_apply),update(automatic_apply) on public.promotion_campaigns to authenticated;
-- Extend only approvals that matched the exact old row; stale approvals stay stale.
update overback_private.coupon_live_approvals a set campaign_snapshot=to_jsonb(c)
from public.promotion_campaigns c where c.id=a.campaign_id and a.campaign_snapshot=to_jsonb(c)-'automatic_apply';
-- Existing invalidate_campaign_preview observes all changed draft fields and clears
-- preview approval; the live snapshot also stops matching after any edit.
create function overback_private.automatic_coupon_quote(p_user uuid,p_address uuid,p_currency text,p_lines jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare q jsonb;c record;p jsonb;net jsonb;plan jsonb;best jsonb;best_total numeric;t timestamptz:=statement_timestamp();n integer:=0;uses bigint;own_uses bigint;amount numeric;
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 if not overback_private.customer_checkout_ready() then raise exception 'checkout_unavailable' using errcode='22023';end if;
 q:=overback_private.checkout_quote(p_address,p_currency,p_lines);
 -- Deterministic tie break by campaign UUID; scan at most 32 matching campaigns.
 -- If an administrator exceeds the evaluation bound, fail explicitly rather than
 -- claim that an arbitrary subset is the best offer.
 for c in select a.* from public.promotion_campaigns a where a.automatic_apply and a.preview_enabled and not a.archived and a.code is not null
  and a.starts_at<=t and a.ends_at>t and (a.region_id is null or a.region_id::text=q->>'region_id') and a.minimum_yer<=(q->>'products_yer')::numeric
  and overback_private.coupon_live_active(a.id) order by a.id limit 33 loop
  n:=n+1;if n>32 then raise exception 'automatic_campaign_limit_exceeded' using errcode='22023';end if;
  select count(*),count(*) filter(where ch.customer_id=p_user) into uses,own_uses
  from overback_private.coupon_checkout_holds ch join overback_private.checkout_holds h on h.id=ch.hold_id
  where ch.campaign_id=c.id and (h.converted_at is not null or (h.released_at is null and h.expires_at>t and ch.expires_at>t));
  if (c.max_uses is not null and uses>=c.max_uses) or (c.max_per_customer is not null and own_uses>=c.max_per_customer) then continue;end if;
  begin
   plan:=overback_private.plan_promotion(c.id,q,c.code,t);
   p:=overback_private.discounted_order_pricing(c.id,q,c.code,t);
   net:=overback_private.coupon_net_quote(q,p);
  exception when invalid_parameter_value then
   -- Existing unsupported free units, zero saving or nonuniform unit prices.
   if sqlerrm not in ('promotion_zero_total_unsupported','promotion_free_unit_unsupported','coupon_unit_rounding_not_supported','coupon_pricing_mismatch') then raise;end if;
   continue;
  end;
  amount:=(net->>'total_display')::numeric;
  if best_total is null or amount<best_total then
   best_total:=amount;best:=jsonb_build_object('code',c.code,'quote',jsonb_build_object('base_quote',q,'preview',plan,'net_quote',net));
  end if;
 end loop;
 return best;
end $fn$;
create function public.overback_automatic_coupon_quote(p_user uuid,p_address uuid,p_currency text,p_lines jsonb)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select overback_private.automatic_coupon_quote(p_user,p_address,p_currency,p_lines)
$fn$;
revoke all on function overback_private.automatic_coupon_quote(uuid,uuid,text,jsonb),public.overback_automatic_coupon_quote(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function overback_private.automatic_coupon_quote(uuid,uuid,text,jsonb),public.overback_automatic_coupon_quote(uuid,uuid,text,jsonb) to authenticated;
