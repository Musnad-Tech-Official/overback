-- Stage 14A: protected campaign drafts, never applied to a checkout yet.
create table public.promotion_campaigns(
 id uuid primary key default gen_random_uuid(),
 title text not null check(char_length(btrim(title)) between 1 and 100),
 code text unique check(code is null or code ~ '^[A-Z0-9][A-Z0-9_-]{2,31}$'),
 kind text not null check(kind in ('percentage','fixed_yer','free_delivery')),
 amount numeric not null check(amount=trunc(amount)),
 minimum_yer numeric not null default 0 check(minimum_yer=trunc(minimum_yer) and minimum_yer between 0 and 999999999999),
 region_id uuid references public.pricing_regions(id) on delete restrict,
 starts_at timestamptz not null check(isfinite(starts_at)),
 ends_at timestamptz not null check(isfinite(ends_at)),
 max_uses integer check(max_uses between 1 and 1000000),
 max_per_customer integer check(max_per_customer between 1 and 1000),
 archived boolean not null default false,
 created_at timestamptz not null default now(),
 check(ends_at>starts_at),
 check((kind='percentage' and amount between 1 and 100) or (kind='fixed_yer' and amount between 1 and 999999999999) or (kind='free_delivery' and amount=0)),
 check(max_uses is null or max_per_customer is null or max_per_customer<=max_uses)
);
alter table public.promotion_campaigns enable row level security;
revoke all on public.promotion_campaigns from public,anon,authenticated;
grant select on public.promotion_campaigns to authenticated;
grant insert(title,code,kind,amount,minimum_yer,region_id,starts_at,ends_at,max_uses,max_per_customer),update(title,code,kind,amount,minimum_yer,region_id,starts_at,ends_at,max_uses,max_per_customer,archived) on public.promotion_campaigns to authenticated;
create policy campaigns_manager_read on public.promotion_campaigns for select to authenticated using ((select overback_private.catalog_manager()));
create policy campaigns_manager_insert on public.promotion_campaigns for insert to authenticated with check ((select overback_private.catalog_manager()));
create policy campaigns_manager_update on public.promotion_campaigns for update to authenticated using ((select overback_private.catalog_manager()) and not archived) with check ((select overback_private.catalog_manager()));
create index promotion_campaigns_admin_idx on public.promotion_campaigns(created_at desc,id);
-- Private calculation primitive, no client execution grant.
create function overback_private.promotion_discount_yer(p_kind text,p_amount numeric,p_products numeric,p_delivery numeric)
returns numeric language plpgsql immutable security invoker set search_path='' as $fn$
begin
 if p_kind is null or p_amount is null or p_products is null or p_delivery is null
 or p_products not between 0 and 9999999999999999 or p_delivery not between 0 and 999999999999
 or p_products<>trunc(p_products) or p_delivery<>trunc(p_delivery) or p_amount<>trunc(p_amount) then raise exception 'invalid_discount_input' using errcode='22023';end if;
 case p_kind
 when 'percentage' then if p_amount not between 1 and 100 then raise exception 'invalid_discount_input' using errcode='22023';end if;return floor(p_products*p_amount/100);
 when 'fixed_yer' then if p_amount not between 1 and 999999999999 then raise exception 'invalid_discount_input' using errcode='22023';end if;return least(p_products,p_amount);
 when 'free_delivery' then if p_amount<>0 then raise exception 'invalid_discount_input' using errcode='22023';end if;return p_delivery;
 else raise exception 'invalid_discount_input' using errcode='22023';
 end case;
end $fn$;
revoke all on function overback_private.promotion_discount_yer(text,numeric,numeric,numeric) from public,anon,authenticated;
