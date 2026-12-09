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


-- Candidate: group eligibility and scoped merchandise discount. No change to hold/order/refund schema.
-- Each required variant must meet its minimum quantity. All quantities of those variants qualify;
-- unrelated merchandise receives zero discount. Minimum basket spend retains its original meaning.
create function overback_private.valid_promotion_group(p jsonb)
returns boolean language plpgsql immutable security invoker set search_path='' as $fn$
begin
 if jsonb_typeof(p) is distinct from 'array' or octet_length(p::text)>2000 then return false;end if;
 if jsonb_array_length(p)=0 then return true;end if;
 if jsonb_array_length(p) not between 2 and 10 then return false;end if;
 if exists(select 1 from jsonb_array_elements(p) g where jsonb_typeof(g) is distinct from 'object' or not (g ?& array['variant_id','quantity'])) then return false;end if;
 if exists(select 1 from jsonb_array_elements(p) g where (select count(*) from jsonb_object_keys(g))<>2 or coalesce(g->>'variant_id','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or jsonb_typeof(g->'quantity') is distinct from 'number' or coalesce(g->>'quantity','') !~ '^[1-9][0-9]?$') then return false;end if;
 return (select count(distinct g->>'variant_id')=jsonb_array_length(p) from jsonb_array_elements(p) g);
end $fn$;
revoke all on function overback_private.valid_promotion_group(jsonb) from public,anon,authenticated;
grant execute on function overback_private.valid_promotion_group(jsonb) to authenticated;
alter table public.promotion_campaigns add column group_requirements jsonb not null default '[]'::jsonb check(overback_private.valid_promotion_group(group_requirements));
grant insert(group_requirements),update(group_requirements) on public.promotion_campaigns to authenticated;
-- Reject references to nonexistent variants even when the Data API is used directly.
-- Existing archived/inactive variants remain valid historical references.
create function overback_private.check_promotion_group_references()
returns trigger language plpgsql security invoker set search_path='' as $fn$
begin
 if not overback_private.valid_promotion_group(new.group_requirements) then raise exception 'invalid_promotion_group' using errcode='22023';end if;
 if exists(select 1 from jsonb_array_elements(new.group_requirements) g where not exists(select 1 from public.catalog_variants v where v.id=(g->>'variant_id')::uuid)) then raise exception 'promotion_group_variant_missing' using errcode='23503';end if;
 return new;
end $fn$;
revoke all on function overback_private.check_promotion_group_references() from public,anon,authenticated;
create trigger check_promotion_group_references before insert or update of group_requirements on public.promotion_campaigns for each row execute function overback_private.check_promotion_group_references();
-- Preserve only approvals that matched before the additive schema upgrade.
update overback_private.coupon_live_approvals a set campaign_snapshot=to_jsonb(c)
from public.promotion_campaigns c where a.campaign_id=c.id and a.campaign_snapshot=to_jsonb(c)-'group_requirements';
create or replace function overback_private.plan_promotion(p_campaign uuid,p_quote jsonb,p_code text,p_at timestamptz)
returns jsonb language plpgsql stable security invoker set search_path='' as $fn$
declare c public.promotion_campaigns%rowtype; cur text; factor numeric; rate numeric;
 products numeric; delivery numeric; pd numeric; dd numeric; line_yer jsonb; line_display jsonb; sy numeric; sd numeric;
 eligible_yer numeric;eligible_display numeric;dy numeric; ddy numeric; dm numeric; ddm numeric; ay jsonb; ad jsonb; allocations jsonb;
begin
 select * into c from public.promotion_campaigns where id=p_campaign;
 if not found or c.archived or p_at is null or not isfinite(p_at) or p_at<c.starts_at or p_at>=c.ends_at or c.code is distinct from p_code then raise exception 'promotion_unavailable' using errcode='22023';end if;
 if jsonb_typeof(p_quote) is distinct from 'object' or jsonb_typeof(p_quote->'lines') is distinct from 'array' or p_quote->>'reserved' is distinct from 'false' then raise exception 'invalid_base_quote' using errcode='22023';end if;
 if jsonb_array_length(p_quote->'lines') not between 1 and 30 or octet_length(p_quote::text)>20000 then raise exception 'invalid_base_quote' using errcode='22023';end if;
 if c.region_id is not null and c.region_id::text is distinct from p_quote->>'region_id' then raise exception 'promotion_unavailable' using errcode='22023';end if;
 cur:=p_quote->>'currency';if cur is null or cur not in ('YER','SAR','USD') then raise exception 'invalid_base_quote' using errcode='22023';end if;
 factor:=case when cur='YER' then 1 else 100 end;
 rate:=(p_quote->>'yer_per_unit')::numeric;
 products:=(p_quote->>'products_yer')::numeric;delivery:=(p_quote->>'delivery_yer')::numeric;
 pd:=(p_quote->>'products_display')::numeric*factor;dd:=(p_quote->>'delivery_display')::numeric*factor;
 if rate is null or not (rate>0 and rate<=999999999999) or (cur='YER' and rate<>1) or products is null or delivery is null or pd is null or dd is null
 or not (pd between 0 and 999999999999999999) or not (dd between 0 and 999999999999999999) or pd<>trunc(pd) or dd<>trunc(dd)
 or (p_quote->>'total_yer')::numeric is distinct from products+delivery or (p_quote->>'total_display')::numeric*factor is distinct from pd+dd
 or (cur='YER' and (pd<>products or dd<>delivery)) then raise exception 'invalid_base_quote' using errcode='22023';end if;
 if products<c.minimum_yer then raise exception 'promotion_unavailable' using errcode='22023';end if;
 if exists(select 1 from jsonb_array_elements(p_quote->'lines') x where jsonb_typeof(x) is distinct from 'object' or coalesce(x->>'quantity','') !~ '^[1-9][0-9]?$' or coalesce(x->>'unit_yer','') !~ '^[0-9]{1,16}$' or coalesce(x->>'unit_display','') !~ '^[0-9]{1,16}([.][0-9]{1,2})?$') then raise exception 'invalid_base_quote' using errcode='22023';end if;
 select jsonb_agg(jsonb_build_object('id',x->>'variant_id','weight',trunc((x->>'unit_yer')::numeric*(x->>'quantity')::numeric)::text)),
 jsonb_agg(jsonb_build_object('id',x->>'variant_id','weight',trunc((x->>'unit_display')::numeric*(x->>'quantity')::numeric*factor)::text)),
 sum((x->>'unit_yer')::numeric*(x->>'quantity')::numeric),sum((x->>'unit_display')::numeric*(x->>'quantity')::numeric*factor)
 into line_yer,line_display,sy,sd from jsonb_array_elements(p_quote->'lines') x;
 if sy is distinct from products or sd is distinct from pd then raise exception 'invalid_base_quote' using errcode='22023';end if;
 eligible_yer:=products;eligible_display:=pd;
 if jsonb_array_length(c.group_requirements)>0 then
  if exists(select 1 from jsonb_array_elements(c.group_requirements) g where not exists(select 1 from jsonb_array_elements(p_quote->'lines') l where l->>'variant_id'=g->>'variant_id' and (l->>'quantity')::integer >= (g->>'quantity')::integer)) then raise exception 'promotion_group_unavailable' using errcode='22023';end if;
  select jsonb_agg(jsonb_build_object('id',x->>'variant_id','weight',case when exists(select 1 from jsonb_array_elements(c.group_requirements) g where g->>'variant_id'=x->>'variant_id') then trunc((x->>'unit_yer')::numeric*(x->>'quantity')::numeric)::text else '0' end)),
  jsonb_agg(jsonb_build_object('id',x->>'variant_id','weight',case when exists(select 1 from jsonb_array_elements(c.group_requirements) g where g->>'variant_id'=x->>'variant_id') then trunc((x->>'unit_display')::numeric*(x->>'quantity')::numeric*factor)::text else '0' end))
  into line_yer,line_display from jsonb_array_elements(p_quote->'lines') x;
  select sum((v->>'weight')::numeric) into eligible_yer from jsonb_array_elements(line_yer) v;
  select sum((v->>'weight')::numeric) into eligible_display from jsonb_array_elements(line_display) v;
 end if;
 dy:=case when c.kind='free_delivery' then 0 else overback_private.promotion_discount_yer(c.kind,c.amount,eligible_yer,delivery) end;
 ddy:=case when c.kind='free_delivery' then overback_private.promotion_discount_yer(c.kind,c.amount,products,delivery) else 0 end;
 -- Full product discounts must zero the displayed total despite per-unit FX rounding.
 dm:=case when dy=eligible_yer then eligible_display else least(eligible_display,round(dy/rate*factor)) end;
 ddm:=case when c.kind='free_delivery' then dd else 0 end;
 ay:=overback_private.allocate_promotion_minor(line_yer,dy);
 ad:=overback_private.allocate_promotion_minor(line_display,dm);
 select jsonb_agg(jsonb_build_object('variant_id',y->>'id','discount_yer',y->>'discount','discount_display_minor',d->>'discount') order by y->>'id')
 into allocations from jsonb_array_elements(ay) y join jsonb_array_elements(ad) d on y->>'id'=d->>'id';
 return jsonb_build_object('simulation_only',true,'campaign_id',c.id,'campaign_kind',c.kind,'campaign_amount',c.amount::text,'currency',cur,'minor_factor',factor,
 'products_discount_yer',dy::text,'delivery_discount_yer',ddy::text,'products_discount_display_minor',dm::text,'delivery_discount_display_minor',ddm::text,
 'net_total_yer',(products+delivery-dy-ddy)::text,'net_total_display_minor',(pd+dd-dm-ddm)::text,'line_discounts',allocations);
end $fn$;
revoke all on function overback_private.plan_promotion(uuid,jsonb,text,timestamptz) from public,anon,authenticated;

create or replace function overback_private.automatic_coupon_quote(p_user uuid,p_address uuid,p_currency text,p_lines jsonb)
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
   if sqlerrm not in ('promotion_group_unavailable','promotion_zero_total_unsupported','promotion_free_unit_unsupported','coupon_unit_rounding_not_supported','coupon_pricing_mismatch') then raise;end if;
   continue;
  end;
  amount:=(net->>'total_display')::numeric;
  if best_total is null or amount<best_total then
   best_total:=amount;best:=jsonb_build_object('code',c.code,'quote',jsonb_build_object('base_quote',q,'preview',plan,'net_quote',net));
  end if;
 end loop;
 return best;
end $fn$;
