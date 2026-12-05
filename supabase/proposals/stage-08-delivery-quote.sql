-- Stage 08 candidate: explicit delivery areas, customer addresses and server quotes.
-- Quote is informational, NOT a reservation or authorization to charge.
create function overback_private.checkout_customer()
returns boolean language sql stable security definer set search_path='' as $fn$
 select auth.uid() is not null and coalesce(auth.jwt()->>'is_anonymous','false')='false'
 and exists(select 1 from auth.users u join auth.sessions s on s.user_id=u.id
 where u.id=auth.uid() and s.id::text=auth.jwt()->>'session_id'
 and u.email_confirmed_at is not null and not u.is_anonymous
 and (u.banned_until is null or u.banned_until<=now()) and (s.not_after is null or s.not_after>now()));
$fn$;
revoke all on function overback_private.checkout_customer() from public,anon,authenticated;
grant execute on function overback_private.checkout_customer() to authenticated;
create table public.delivery_areas(
 id uuid primary key default gen_random_uuid(),
 region_id uuid not null references public.pricing_regions(id) on delete restrict,
 name_ar text not null check(char_length(btrim(name_ar)) between 1 and 100),
 fee_yer numeric(12,0) not null check(fee_yer between 0 and 999999999999),
 active boolean not null default false,
 unique(region_id,name_ar)
);
create table public.customer_addresses(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 area_id uuid not null references public.delivery_areas(id) on delete restrict,
 recipient text not null check(char_length(btrim(recipient)) between 1 and 100),
 phone text not null check(phone ~ '^[+]?[0-9]{7,15}),
 details text not null check(char_length(btrim(details)) between 5 and 500),
 active boolean not null default true,
 created_at timestamptz not null default now()
);
create index customer_addresses_user on public.customer_addresses(user_id,created_at desc);
alter table public.delivery_areas enable row level security;
alter table public.customer_addresses enable row level security;
revoke all on public.delivery_areas,public.customer_addresses from public,anon,authenticated;
grant select on public.delivery_areas to anon,authenticated;
grant insert(region_id,name_ar,fee_yer,active),update(name_ar,fee_yer,active) on public.delivery_areas to authenticated;
create policy delivery_public_read on public.delivery_areas for select to anon,authenticated using(active and exists(select 1 from public.pricing_regions r where r.id=region_id and r.active));
create policy delivery_staff_read on public.delivery_areas for select to authenticated using((select overback_private.catalog_manager()));
create policy delivery_staff_insert on public.delivery_areas for insert to authenticated with check((select overback_private.catalog_manager()));
create policy delivery_staff_update on public.delivery_areas for update to authenticated using((select overback_private.catalog_manager())) with check((select overback_private.catalog_manager()));
grant select on public.customer_addresses to authenticated;
grant insert(area_id,recipient,phone,details),update(active) on public.customer_addresses to authenticated;
create policy address_own_read on public.customer_addresses for select to authenticated using(user_id=(select auth.uid()) and (select overback_private.checkout_customer()));
create policy address_own_insert on public.customer_addresses for insert to authenticated with check(user_id=(select auth.uid()) and (select overback_private.checkout_customer()) and exists(select 1 from public.delivery_areas a join public.pricing_regions r on r.id=a.region_id where a.id=area_id and a.active and r.active));
create policy address_own_archive on public.customer_addresses for update to authenticated using(user_id=(select auth.uid()) and (select overback_private.checkout_customer())) with check(user_id=(select auth.uid()) and (select overback_private.checkout_customer()));
create function overback_private.checkout_quote(p_address uuid,p_currency text,p_lines jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare area public.delivery_areas%rowtype; item jsonb; v uuid; qty integer; offer record;
 rate numeric:=1; rate_key uuid; base numeric:=0; display numeric:=0; delivery numeric; available bigint;
 seen uuid[]:='{}'; snapshots jsonb:='[]';
begin
 if not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 if p_currency is null or p_currency not in ('YER','SAR','USD') or jsonb_typeof(p_lines) is distinct from 'array' then raise exception 'invalid_quote' using errcode='22023';end if;
 if jsonb_array_length(p_lines) not between 1 and 30 or octet_length(p_lines::text)>10000 then raise exception 'invalid_quote' using errcode='22023';end if;
 select a.* into area from public.customer_addresses d join public.delivery_areas a on a.id=d.area_id join public.pricing_regions r on r.id=a.region_id
 where d.id=p_address and d.user_id=auth.uid() and d.active and a.active and r.active;
 if not found then raise exception 'address_unavailable' using errcode='22023';end if;
 perform 1 from public.currencies where code=p_currency and enabled;
 if not found then raise exception 'currency_unavailable' using errcode='22023';end if;
 if p_currency<>'YER' then
 select yer_per_unit,rate_id into rate,rate_key from public.current_exchange_rates where region_id=area.region_id and currency_code=p_currency;
 if not found then raise exception 'currency_unavailable' using errcode='22023';end if;
 end if;
 for item in select value from jsonb_array_elements(p_lines) loop
 if jsonb_typeof(item) is distinct from 'object' or coalesce(item->>'quantity','') !~ '^[1-9][0-9]?$' then raise exception 'invalid_line' using errcode='22023';end if;
 v:=(item->>'variant_id')::uuid;qty:=(item->>'quantity')::integer;
 if v is null or v=any(seen) then raise exception 'duplicate_or_missing_variant' using errcode='22023';end if;
 seen:=array_append(seen,v);
 select o.* into offer from public.catalog_offers o where o.variant_id=v and o.region_id=area.region_id and o.currency_code=p_currency;
 if not found then raise exception 'offer_unavailable' using errcode='22023';end if;
 select coalesce(sum(l.quantity),0) into available from public.inventory_lots l where l.variant_id=v and (l.expires_on is null or l.expires_on >= (now() at time zone 'Asia/Aden')::date);
 if available<qty then raise exception 'insufficient_stock' using errcode='22023';end if;
 base:=base+offer.price_yer::numeric*qty;display:=display+offer.display_price::numeric*qty;
 snapshots:=snapshots||jsonb_build_array(jsonb_build_object('variant_id',v,'quantity',qty,'unit_yer',offer.price_yer,'unit_display',offer.display_price));
 end loop;
 delivery:=case when p_currency='YER' then area.fee_yer else round(area.fee_yer/rate,2) end;
 return jsonb_build_object('region_id',area.region_id,'address_id',p_address,'currency',p_currency,'rate_id',rate_key,'yer_per_unit',rate::text,'lines',snapshots,
 'products_yer',base::text,'delivery_yer',area.fee_yer::text,'total_yer',(base+area.fee_yer)::text,
 'products_display',display::text,'delivery_display',delivery::text,'total_display',(display+delivery)::text,'reserved',false);
end $fn$;
revoke all on function overback_private.checkout_quote(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function overback_private.checkout_quote(uuid,text,jsonb) to authenticated;
create function public.overback_checkout_quote(p_address uuid,p_currency text,p_lines jsonb)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select overback_private.checkout_quote(p_address,p_currency,p_lines);
$fn$;
revoke all on function public.overback_checkout_quote(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.overback_checkout_quote(uuid,text,jsonb) to authenticated;
),
 details text not null check(char_length(btrim(details)) between 5 and 500),
 active boolean not null default true,
 created_at timestamptz not null default now()
);
create index customer_addresses_user on public.customer_addresses(user_id,created_at desc);
alter table public.delivery_areas enable row level security;
alter table public.customer_addresses enable row level security;
revoke all on public.delivery_areas,public.customer_addresses from public,anon,authenticated;
grant select on public.delivery_areas to anon,authenticated;
grant insert(region_id,name_ar,fee_yer,active),update(name_ar,fee_yer,active) on public.delivery_areas to authenticated;
create policy delivery_public_read on public.delivery_areas for select to anon,authenticated using(active and exists(select 1 from public.pricing_regions r where r.id=region_id and r.active));
create policy delivery_staff_read on public.delivery_areas for select to authenticated using((select overback_private.catalog_manager()));
create policy delivery_staff_insert on public.delivery_areas for insert to authenticated with check((select overback_private.catalog_manager()));
create policy delivery_staff_update on public.delivery_areas for update to authenticated using((select overback_private.catalog_manager())) with check((select overback_private.catalog_manager()));
grant select on public.customer_addresses to authenticated;
grant insert(area_id,recipient,phone,details),update(active) on public.customer_addresses to authenticated;
create policy address_own_read on public.customer_addresses for select to authenticated using(user_id=(select auth.uid()) and (select overback_private.checkout_customer()));
create policy address_own_insert on public.customer_addresses for insert to authenticated with check(user_id=(select auth.uid()) and (select overback_private.checkout_customer()) and exists(select 1 from public.delivery_areas a join public.pricing_regions r on r.id=a.region_id where a.id=area_id and a.active and r.active));
create policy address_own_archive on public.customer_addresses for update to authenticated using(user_id=(select auth.uid()) and (select overback_private.checkout_customer())) with check(user_id=(select auth.uid()) and (select overback_private.checkout_customer()));
create function overback_private.checkout_quote(p_address uuid,p_currency text,p_lines jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare area public.delivery_areas%rowtype; item jsonb; v uuid; qty integer; offer record;
 rate numeric:=1; rate_key uuid; base numeric:=0; display numeric:=0; delivery numeric; available bigint;
 seen uuid[]:='{}'; snapshots jsonb:='[]';
begin
 if not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 if p_currency is null or p_currency not in ('YER','SAR','USD') or jsonb_typeof(p_lines) is distinct from 'array' then raise exception 'invalid_quote' using errcode='22023';end if;
 if jsonb_array_length(p_lines) not between 1 and 30 or octet_length(p_lines::text)>10000 then raise exception 'invalid_quote' using errcode='22023';end if;
 select a.* into area from public.customer_addresses d join public.delivery_areas a on a.id=d.area_id join public.pricing_regions r on r.id=a.region_id
 where d.id=p_address and d.user_id=auth.uid() and d.active and a.active and r.active;
 if not found then raise exception 'address_unavailable' using errcode='22023';end if;
 perform 1 from public.currencies where code=p_currency and enabled;
 if not found then raise exception 'currency_unavailable' using errcode='22023';end if;
 if p_currency<>'YER' then
 select yer_per_unit,rate_id into rate,rate_key from public.current_exchange_rates where region_id=area.region_id and currency_code=p_currency;
 if not found then raise exception 'currency_unavailable' using errcode='22023';end if;
 end if;
 for item in select value from jsonb_array_elements(p_lines) loop
 if jsonb_typeof(item) is distinct from 'object' or coalesce(item->>'quantity','') !~ '^[1-9][0-9]?$' then raise exception 'invalid_line' using errcode='22023';end if;
 v:=(item->>'variant_id')::uuid;qty:=(item->>'quantity')::integer;
 if v is null or v=any(seen) then raise exception 'duplicate_or_missing_variant' using errcode='22023';end if;
 seen:=array_append(seen,v);
 select o.* into offer from public.catalog_offers o where o.variant_id=v and o.region_id=area.region_id and o.currency_code=p_currency;
 if not found then raise exception 'offer_unavailable' using errcode='22023';end if;
 select coalesce(sum(l.quantity),0) into available from public.inventory_lots l where l.variant_id=v and (l.expires_on is null or l.expires_on >= (now() at time zone 'Asia/Aden')::date);
 if available<qty then raise exception 'insufficient_stock' using errcode='22023';end if;
 base:=base+offer.price_yer::numeric*qty;display:=display+offer.display_price::numeric*qty;
 snapshots:=snapshots||jsonb_build_array(jsonb_build_object('variant_id',v,'quantity',qty,'unit_yer',offer.price_yer,'unit_display',offer.display_price));
 end loop;
 delivery:=case when p_currency='YER' then area.fee_yer else round(area.fee_yer/rate,2) end;
 return jsonb_build_object('region_id',area.region_id,'address_id',p_address,'currency',p_currency,'rate_id',rate_key,'yer_per_unit',rate::text,'lines',snapshots,
 'products_yer',base::text,'delivery_yer',area.fee_yer::text,'total_yer',(base+area.fee_yer)::text,
 'products_display',display::text,'delivery_display',delivery::text,'total_display',(display+delivery)::text,'reserved',false);
end $fn$;
revoke all on function overback_private.checkout_quote(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function overback_private.checkout_quote(uuid,text,jsonb) to authenticated;
create function public.overback_checkout_quote(p_address uuid,p_currency text,p_lines jsonb)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select overback_private.checkout_quote(p_address,p_currency,p_lines);
$fn$;
revoke all on function public.overback_checkout_quote(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.overback_checkout_quote(uuid,text,jsonb) to authenticated;
