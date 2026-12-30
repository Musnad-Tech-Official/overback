-- Stage 04 candidate. Apply only after Stage 03 gate and explicit migration review.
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
-- Historical rates are internal and immutable through customer/staff clients.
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
