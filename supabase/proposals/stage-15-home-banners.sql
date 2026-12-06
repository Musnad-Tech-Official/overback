-- Home marketing content, administered by the same authorized catalog staff.
create table public.home_banners (
 id uuid primary key default gen_random_uuid(),
 title text not null check(char_length(btrim(title)) between 1 and 100),
 subtitle text not null default '' check(char_length(subtitle)<=240),
 image_url text not null check(char_length(image_url)<=2048 and image_url ~ '^https://[^[:space:]@]+(/[^[:space:]]*)?$'),
 desktop_image_url text check(desktop_image_url is null or (char_length(desktop_image_url)<=2048 and desktop_image_url ~ '^https://[^[:space:]@]+(/[^[:space:]]*)?$')),
 cta text not null default '' check(char_length(cta)<=40),
 target_kind text not null default 'none' check(target_kind in ('none','product','category','catalog')),
 product_id uuid references public.catalog_products(id) on delete restrict,
 category_id uuid references public.catalog_categories(id) on delete restrict,
 region_id uuid references public.pricing_regions(id) on delete restrict,
 sort_order integer not null default 0 check(sort_order between 0 and 100000),
 active boolean not null default false,
 starts_at timestamptz,
 ends_at timestamptz,
 created_at timestamptz not null default now(),
 check(ends_at is null or starts_at is null or ends_at>starts_at),
 check((target_kind='product' and product_id is not null and category_id is null)
 or (target_kind='category' and category_id is not null and product_id is null)
 or (target_kind in ('none','catalog') and product_id is null and category_id is null)),
 check((target_kind='none' and cta='') or (target_kind<>'none' and char_length(btrim(cta)) between 1 and 40))
);
alter table public.home_banners enable row level security;
revoke all on public.home_banners from public,anon,authenticated;
grant select on public.home_banners to anon,authenticated;
grant insert(title,subtitle,image_url,desktop_image_url,cta,target_kind,product_id,category_id,region_id,sort_order,active,starts_at,ends_at),
 update(title,subtitle,image_url,desktop_image_url,cta,target_kind,product_id,category_id,region_id,sort_order,active,starts_at,ends_at) on public.home_banners to authenticated;
create index home_banners_visible_idx on public.home_banners(active,sort_order,id);
create policy home_banners_staff_read on public.home_banners for select to authenticated using ((select overback_private.catalog_manager()));
create policy home_banners_staff_insert on public.home_banners for insert to authenticated with check ((select overback_private.catalog_manager()));
create policy home_banners_staff_update on public.home_banners for update to authenticated using ((select overback_private.catalog_manager())) with check ((select overback_private.catalog_manager()));
create policy home_banners_public_read on public.home_banners for select to anon,authenticated using (
 active and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now())
 and (region_id is null or exists(select 1 from public.pricing_regions r where r.id=region_id and r.active))
 and (target_kind<>'category' or exists(select 1 from public.catalog_categories c where c.id=category_id and c.active))
 and (target_kind<>'product' or exists(select 1 from public.catalog_products p join public.catalog_categories c on c.id=p.category_id where p.id=product_id and p.active and c.active))
);
