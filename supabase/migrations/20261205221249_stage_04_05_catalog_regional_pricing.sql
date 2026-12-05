-- Integrated stage 04/05 schema candidate; review and verify before applying as a migration.
-- Pricing regions are commercial price zones, not necessarily governorates.
create table public.pricing_regions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z][a-z0-9_-]{1,39}$'),
  name_ar text not null check (char_length(btrim(name_ar)) between 1 and 100),
  active boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.currencies (
  code text primary key check(code in ('YER','SAR','USD')),
  name_ar text not null,
  enabled boolean not null default false,
  check(code <> 'YER' or enabled)
);
insert into public.currencies(code,name_ar,enabled) values
 ('YER','ريال يمني',true),('SAR','ريال سعودي',false),('USD','دولار أمريكي',false);
alter table public.pricing_regions enable row level security;
alter table public.currencies enable row level security;
revoke all on public.pricing_regions,public.currencies from public,anon,authenticated;
grant select on public.pricing_regions,public.currencies to anon,authenticated;
create policy pricing_regions_active_read on public.pricing_regions for select to anon,authenticated using(active);
create policy currencies_enabled_read on public.currencies for select to anon,authenticated using(enabled);
-- Historical rates are internal and append-only through the current-rate write trigger.
-- Unit: YER per ONE unit of foreign currency. YER-to-YER is always exactly 1.
create table overback_private.exchange_rate_history (
  id uuid primary key default gen_random_uuid(),
  region_id uuid not null references public.pricing_regions(id) on delete restrict,
  currency_code text not null references public.currencies(code) on delete restrict check(currency_code in ('SAR','USD')),
  yer_per_unit numeric(24,8) not null check(yer_per_unit>0 and yer_per_unit<10000000000000000),
  effective_at timestamptz not null,
  recorded_at timestamptz not null default now(),
  recorded_by uuid not null,
  unique(region_id,currency_code,effective_at)
);
alter table overback_private.exchange_rate_history enable row level security;
revoke all on overback_private.exchange_rate_history from public,anon,authenticated;
-- Order snapshots in later stages must retain source currency, exact rate and base YER
-- amount; never recompute finalized orders from current rates. Explicit product prices
-- by region are a separate table in the product stage. No inferred real exchange rates.

-- Staff authorization is checked against the live membership and session, not editable metadata.
create function overback_private.catalog_manager()
returns boolean language sql stable security definer set search_path='' as $fn$
 select auth.uid() is not null and coalesce(auth.jwt()->>'is_anonymous','false')='false'
 and exists(select 1 from public.staff_memberships m join auth.users u on u.id=m.user_id
 join auth.sessions s on s.user_id=u.id
 where m.user_id=auth.uid() and m.active and m.role in ('owner','admin')
 and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now())
 and u.email_confirmed_at is not null and not u.is_anonymous
 and (u.banned_until is null or u.banned_until<=now()));
$fn$;
revoke all on function overback_private.catalog_manager() from public,anon,authenticated;
grant execute on function overback_private.catalog_manager() to authenticated;

create table public.catalog_categories(
 id uuid primary key default gen_random_uuid(),
 name_ar text not null check(char_length(btrim(name_ar)) between 1 and 100),
 sort_order integer not null default 0 check(sort_order between 0 and 100000),
 active boolean not null default false,
 created_at timestamptz not null default now()
);
create unique index catalog_category_name_unique on public.catalog_categories(lower(btrim(name_ar)));
create table public.catalog_products(
 id uuid primary key default gen_random_uuid(),
 category_id uuid not null references public.catalog_categories(id) on delete restrict,
 name_ar text not null check(char_length(btrim(name_ar)) between 1 and 180),
 description text not null default '' check(char_length(description)<=4000),
 image_url text check(image_url is null or (char_length(image_url)<=2048 and image_url ~ '^https://[^[:space:]]+$')),
 active boolean not null default false,
 created_at timestamptz not null default now()
);
create index catalog_products_category on public.catalog_products(category_id);
create table public.catalog_variants(
 id uuid primary key default gen_random_uuid(),
 product_id uuid not null references public.catalog_products(id) on delete restrict,
 sku text not null unique check(sku ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$'),
 name_ar text not null check(char_length(btrim(name_ar)) between 1 and 120),
 barcode text unique check(barcode is null or barcode ~ '^[0-9A-Za-z_-]{1,64}$'),
 active boolean not null default false,
 created_at timestamptz not null default now()
);
create index catalog_variants_product on public.catalog_variants(product_id);
-- Base prices are whole YER and explicit per variant/region, never inferred from another zone.
create table public.catalog_prices(
 variant_id uuid not null references public.catalog_variants(id) on delete restrict,
 region_id uuid not null references public.pricing_regions(id) on delete restrict,
 price_yer numeric(14,0) not null check(price_yer>0 and price_yer<=999999999999),
 active boolean not null default false,
 primary key(variant_id,region_id)
);
create index catalog_prices_region on public.catalog_prices(region_id,variant_id);
create table public.current_exchange_rates(
 region_id uuid not null references public.pricing_regions(id) on delete restrict,
 currency_code text not null references public.currencies(code) on delete restrict check(currency_code in ('SAR','USD')),
 yer_per_unit numeric(24,8) not null check(yer_per_unit>0 and yer_per_unit<10000000000000000),
 rate_id uuid not null references overback_private.exchange_rate_history(id) on delete restrict,
 effective_at timestamptz not null,
 primary key(region_id,currency_code)
);
-- Each current-rate write creates an immutable history record. The trigger ignores
-- any client-supplied identity or timestamp and binds them to the authenticated actor.
create function overback_private.record_catalog_rate()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if TG_OP='UPDATE' then
  if NEW.region_id is distinct from OLD.region_id or NEW.currency_code is distinct from OLD.currency_code then raise exception 'rate_identity_immutable' using errcode='22023';end if;
  if NEW.yer_per_unit=OLD.yer_per_unit then return OLD;end if;
 end if;
 NEW.effective_at:=clock_timestamp();
 insert into overback_private.exchange_rate_history(region_id,currency_code,yer_per_unit,effective_at,recorded_by)
 values(NEW.region_id,NEW.currency_code,NEW.yer_per_unit,NEW.effective_at,auth.uid()) returning id into NEW.rate_id;
 return NEW;
end;
$fn$;
revoke all on function overback_private.record_catalog_rate() from public,anon,authenticated;
create trigger catalog_rate_history before insert or update on public.current_exchange_rates for each row execute function overback_private.record_catalog_rate();

-- No DELETE grants: disable records to preserve identity and future order references.
do $policy$ declare t text;begin
 foreach t in array array['pricing_regions','currencies','catalog_categories','catalog_products','catalog_variants','catalog_prices','current_exchange_rates'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select on public.%I to anon,authenticated',t);
  execute format('create policy catalog_staff_read on public.%I for select to authenticated using ((select overback_private.catalog_manager()))',t);
  execute format('create policy catalog_staff_insert on public.%I for insert to authenticated with check ((select overback_private.catalog_manager()))',t);
  execute format('create policy catalog_staff_update on public.%I for update to authenticated using ((select overback_private.catalog_manager())) with check ((select overback_private.catalog_manager()))',t);
 end loop;
end $policy$;
grant insert(code,name_ar,active),update(name_ar,active) on public.pricing_regions to authenticated;
grant update(enabled) on public.currencies to authenticated;
grant insert(name_ar,sort_order,active),update(name_ar,sort_order,active) on public.catalog_categories to authenticated;
grant insert(category_id,name_ar,description,image_url,active),update(category_id,name_ar,description,image_url,active) on public.catalog_products to authenticated;
grant insert(product_id,sku,name_ar,barcode,active),update(sku,name_ar,barcode,active) on public.catalog_variants to authenticated;
grant insert(variant_id,region_id,price_yer,active),update(price_yer,active) on public.catalog_prices to authenticated;
grant insert(region_id,currency_code,yer_per_unit),update(yer_per_unit) on public.current_exchange_rates to authenticated;
create policy catalog_category_public on public.catalog_categories for select to anon,authenticated using(active);
create policy catalog_product_public on public.catalog_products for select to anon,authenticated using(active and exists(select 1 from public.catalog_categories c where c.id=category_id and c.active));
create policy catalog_variant_public on public.catalog_variants for select to anon,authenticated using(active and exists(select 1 from public.catalog_products p join public.catalog_categories c on c.id=p.category_id where p.id=product_id and p.active and c.active));
create policy catalog_price_public on public.catalog_prices for select to anon,authenticated using(active and exists(select 1 from public.catalog_variants v join public.catalog_products p on p.id=v.product_id join public.catalog_categories c on c.id=p.category_id where v.id=variant_id and v.active and p.active and c.active) and exists(select 1 from public.pricing_regions r where r.id=region_id and r.active));
create policy catalog_rate_public on public.current_exchange_rates for select to anon,authenticated using(exists(select 1 from public.pricing_regions r where r.id=region_id and r.active) and exists(select 1 from public.currencies c where c.code=currency_code and c.enabled));
-- Security-invoker view, explicitly checks publication even for a staff browsing session.
-- The displayed foreign quote is rounded by PostgreSQL; future checkout must snapshot
-- rate_id and independently validate availability and pricing inside its transaction.
create view public.catalog_offers with (security_invoker=true) as
select v.id as variant_id,p.id as product_id,c.id as category_id,c.name_ar as category_name,
 p.name_ar as product_name,v.name_ar as variant_name,p.description,p.image_url,pr.region_id,
 cu.code as currency_code,pr.price_yer as price_sort,pr.price_yer::text as price_yer,
 (case when cu.code='YER' then pr.price_yer else round(pr.price_yer/nullif(fx.yer_per_unit,0),2) end)::text as display_price,
 fx.rate_id,
 concat(p.name_ar,' ',v.name_ar,' ',c.name_ar,' ',v.sku) as search_text
from public.catalog_prices pr join public.catalog_variants v on v.id=pr.variant_id
join public.catalog_products p on p.id=v.product_id
join public.catalog_categories c on c.id=p.category_id
join public.pricing_regions r on r.id=pr.region_id
cross join public.currencies cu
left join public.current_exchange_rates fx on fx.region_id=pr.region_id and fx.currency_code=cu.code
where pr.active and v.active and p.active and c.active and r.active and cu.enabled
and (cu.code='YER' or (fx.rate_id is not null and round(pr.price_yer/nullif(fx.yer_per_unit,0),2)>0));
revoke all on public.catalog_offers from public,anon,authenticated;
grant select on public.catalog_offers to anon,authenticated;
