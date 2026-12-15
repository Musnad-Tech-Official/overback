-- Candidate only: qualify in isolated SQL QA before applying to hosted Supabase.
-- Return product IDs, never individual sales, customers, amounts or exact sales counts.
create function overback_private.home_bestsellers(p_region uuid)
returns jsonb language sql stable security definer set search_path='' as $fn$
 select coalesce(jsonb_agg(s.product_id order by s.units desc,s.product_id),'[]'::jsonb)
 from (
  select v.product_id,sum(l.quantity)::bigint as units
  from public.customer_orders o
  join overback_private.delivery_outcomes d on d.order_id=o.id and d.outcome='delivered'
  join public.customer_order_lines l on l.order_id=o.id
  join public.catalog_variants v on v.id=l.variant_id and v.active
  join public.catalog_products p on p.id=v.product_id and p.active
  join public.catalog_categories c on c.id=p.category_id and c.active
  join public.pricing_regions r on r.id=o.region_id and r.active
  where o.region_id=p_region and o.status='delivered'
   and d.created_at>=statement_timestamp()-interval '30 days'
   and not exists(select 1 from overback_private.customer_returns rr where rr.order_id=o.id)
   and exists(select 1 from public.catalog_prices pr where pr.variant_id=v.id and pr.region_id=p_region and pr.active)
  group by v.product_id having count(distinct o.customer_id)>=3
  order by units desc,v.product_id limit 12
 ) s
$fn$;
create function public.overback_home_bestsellers(p_region uuid)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select overback_private.home_bestsellers(p_region)
$fn$;
revoke all on function overback_private.home_bestsellers(uuid),public.overback_home_bestsellers(uuid) from public,anon,authenticated;
grant execute on function overback_private.home_bestsellers(uuid),public.overback_home_bestsellers(uuid) to anon,authenticated;

-- Only observe real active base-price changes after installation. No synthetic comparison prices.
create table overback_private.catalog_price_observations(
 variant_id uuid not null,region_id uuid not null,
 observed_price numeric(14,0) not null check(observed_price>0),
 observed_active boolean not null,
 observed_since timestamptz not null,
 previous_price numeric(14,0),
 reduced_at timestamptz,
 primary key(variant_id,region_id),
 foreign key(variant_id,region_id) references public.catalog_prices(variant_id,region_id) on delete cascade,
 check((previous_price is null)=(reduced_at is null)),
 check(previous_price is null or previous_price>observed_price)
);
alter table overback_private.catalog_price_observations enable row level security;
revoke all on overback_private.catalog_price_observations from public,anon,authenticated;
insert into overback_private.catalog_price_observations(variant_id,region_id,observed_price,observed_active,observed_since)
select variant_id,region_id,price_yer,active,statement_timestamp() from public.catalog_prices;
create function overback_private.observe_catalog_price()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare prior overback_private.catalog_price_observations%rowtype;now_at timestamptz:=statement_timestamp();previous numeric;reduced timestamptz;
begin
 select * into prior from overback_private.catalog_price_observations where variant_id=new.variant_id and region_id=new.region_id for update;
 if found and prior.observed_price=new.price_yer and prior.observed_active=new.active then return new;end if;
 if tg_op='UPDATE' and found and old.variant_id=new.variant_id and old.region_id=new.region_id
   and old.active and new.active and prior.observed_active and prior.observed_price=old.price_yer
   and old.price_yer>new.price_yer and prior.observed_since<=now_at-interval '24 hours' then
  previous:=old.price_yer;reduced:=now_at;
 end if;
 insert into overback_private.catalog_price_observations(variant_id,region_id,observed_price,observed_active,observed_since,previous_price,reduced_at)
 values(new.variant_id,new.region_id,new.price_yer,new.active,now_at,previous,reduced)
 on conflict(variant_id,region_id) do update set observed_price=excluded.observed_price,observed_active=excluded.observed_active,observed_since=excluded.observed_since,previous_price=excluded.previous_price,reduced_at=excluded.reduced_at;
 return new;
end $fn$;
revoke all on function overback_private.observe_catalog_price() from public,anon,authenticated;
create trigger observe_catalog_price after insert or update of price_yer,active on public.catalog_prices
for each row execute function overback_private.observe_catalog_price();
-- YER only: never compare FX-converted prices as if an exchange-rate change were a product discount.
create function overback_private.home_price_reductions(p_region uuid)
returns jsonb language sql stable security definer set search_path='' as $fn$
 select coalesce(jsonb_agg(jsonb_build_object('variant_id',s.variant_id,'previous_yer',s.previous_price::text,'current_yer',s.observed_price::text) order by s.reduced_at desc,s.variant_id),'[]'::jsonb)
 from (
  select h.variant_id,h.previous_price,h.observed_price,h.reduced_at
  from overback_private.catalog_price_observations h
  join public.catalog_prices pr on pr.variant_id=h.variant_id and pr.region_id=h.region_id and pr.active and pr.price_yer=h.observed_price
  join public.catalog_variants v on v.id=h.variant_id and v.active
  join public.catalog_products p on p.id=v.product_id and p.active
  join public.catalog_categories c on c.id=p.category_id and c.active
  join public.pricing_regions r on r.id=h.region_id and r.active
  where h.region_id=p_region and h.observed_active and h.previous_price>h.observed_price
   and h.reduced_at>=statement_timestamp()-interval '30 days'
  order by h.reduced_at desc,h.variant_id limit 24
 ) s
$fn$;
create function public.overback_home_price_reductions(p_region uuid)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select overback_private.home_price_reductions(p_region)
$fn$;
revoke all on function overback_private.home_price_reductions(uuid),public.overback_home_price_reductions(uuid) from public,anon,authenticated;
grant execute on function overback_private.home_price_reductions(uuid),public.overback_home_price_reductions(uuid) to anon,authenticated;
