-- Audit remediation: consistent email-verified staff sessions, RLS initplan & policy consolidation,
-- covering indexes for all unindexed foreign keys, exact numeric scale on promotion_campaigns.amount,
-- and revoking legacy unguarded return-policy writer.

-- 1. Consistent verified-email staff session predicate across all staff role helpers
create or replace function overback_private.staff_session_verified()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and coalesce(((select auth.jwt()) ->> 'is_anonymous'), 'false') = 'false'
    and exists (
      select 1
      from auth.users u
      join auth.sessions s on s.user_id = u.id
      where u.id = auth.uid()
        and s.id::text = ((select auth.jwt()) ->> 'session_id')
        and (s.not_after is null or s.not_after > now())
        and u.email_confirmed_at is not null
        and nullif(u.email, '') is not null
        and not u.is_anonymous
        and (u.banned_until is null or u.banned_until <= now())
    );
$$;
revoke all on function overback_private.staff_session_verified() from public, anon, authenticated;

create or replace function overback_private.banner_manager()
returns boolean language sql stable security definer set search_path = '' as $$
  select overback_private.staff_session_verified()
    and exists (
      select 1 from public.staff_memberships m
      where m.user_id = auth.uid() and m.active and m.role in ('owner', 'admin', 'content')
    );
$$;

create or replace function overback_private.courier_access()
returns boolean language sql stable security definer set search_path = '' as $$
  select overback_private.staff_session_verified()
    and exists (
      select 1 from public.staff_memberships m
      where m.user_id = auth.uid() and m.active and m.role = 'courier'
    );
$$;

create or replace function overback_private.order_manager()
returns boolean language sql stable security definer set search_path = '' as $$
  select overback_private.staff_session_verified()
    and exists (
      select 1 from public.staff_memberships m
      where m.user_id = auth.uid() and m.active and m.role in ('owner', 'admin', 'sales')
    );
$$;

create or replace function overback_private.payment_manager()
returns boolean language sql stable security definer set search_path = '' as $$
  select overback_private.staff_session_verified()
    and exists (
      select 1 from public.staff_memberships m
      where m.user_id = auth.uid() and m.active and m.role in ('owner', 'admin', 'accountant')
    );
$$;

create or replace function overback_private.pos_return_manager()
returns boolean language sql stable security definer set search_path = '' as $$
  select overback_private.staff_session_verified()
    and exists (
      select 1 from public.staff_memberships m
      where m.user_id = auth.uid() and m.active and m.role in ('owner', 'admin')
    );
$$;

create or replace function overback_private.support_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select overback_private.staff_session_verified()
    and exists (
      select 1 from public.staff_memberships m
      where m.user_id = auth.uid() and m.active and m.role in ('owner', 'admin', 'support')
    );
$$;

-- 2. Revoke direct execution of legacy unguarded return-policy RPC (guarded RPC remains callable)
revoke all on function public.overback_save_return_policy(text, uuid, boolean, integer, boolean) from public, anon, authenticated;
revoke all on function overback_private.save_return_policy(text, uuid, boolean, integer, boolean) from public, anon, authenticated;

-- 3. Tighten promotion_campaigns.amount to exact numeric(14,2)
alter table public.promotion_campaigns
  alter column amount type numeric(14, 2);

-- 4. Fix auth_rls_initplan (4 policies on customer_profiles and staff_memberships)
drop policy if exists customer_insert_own on public.customer_profiles;
create policy customer_insert_own on public.customer_profiles
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and coalesce(((select auth.jwt()) ->> 'is_anonymous'), 'false') = 'false'
  );

drop policy if exists customer_read_own on public.customer_profiles;
create policy customer_read_own on public.customer_profiles
  for select to authenticated
  using (
    (select auth.uid()) = user_id
    and coalesce(((select auth.jwt()) ->> 'is_anonymous'), 'false') = 'false'
  );

drop policy if exists customer_update_own on public.customer_profiles;
create policy customer_update_own on public.customer_profiles
  for update to authenticated
  using (
    (select auth.uid()) = user_id
    and coalesce(((select auth.jwt()) ->> 'is_anonymous'), 'false') = 'false'
  )
  with check (
    (select auth.uid()) = user_id
    and coalesce(((select auth.jwt()) ->> 'is_anonymous'), 'false') = 'false'
  );

drop policy if exists staff_read_own on public.staff_memberships;
create policy staff_read_own on public.staff_memberships
  for select to authenticated
  using (
    active
    and (select auth.uid()) = user_id
    and coalesce(((select auth.jwt()) ->> 'is_anonymous'), 'false') = 'false'
  );

-- 5. Consolidate all 15 multiple_permissive_policies on public tables (exact same access semantics)

-- 5.1 catalog_categories
drop policy if exists catalog_category_public on public.catalog_categories;
drop policy if exists catalog_staff_read on public.catalog_categories;
create policy catalog_category_anon_read on public.catalog_categories
  for select to anon using (active);
create policy catalog_category_auth_read on public.catalog_categories
  for select to authenticated using (active or (select overback_private.catalog_manager()));

-- 5.2 catalog_prices
drop policy if exists catalog_price_public on public.catalog_prices;
drop policy if exists catalog_staff_read on public.catalog_prices;
create policy catalog_price_anon_read on public.catalog_prices
  for select to anon using (
    active
    and exists (
      select 1 from public.catalog_variants v
      join public.catalog_products p on p.id = v.product_id
      join public.catalog_categories c on c.id = p.category_id
      where v.id = catalog_prices.variant_id and v.active and p.active and c.active
    )
    and exists (select 1 from public.pricing_regions r where r.id = catalog_prices.region_id and r.active)
  );
create policy catalog_price_auth_read on public.catalog_prices
  for select to authenticated using (
    (select overback_private.catalog_manager())
    or (
      active
      and exists (
        select 1 from public.catalog_variants v
        join public.catalog_products p on p.id = v.product_id
        join public.catalog_categories c on c.id = p.category_id
        where v.id = catalog_prices.variant_id and v.active and p.active and c.active
      )
      and exists (select 1 from public.pricing_regions r where r.id = catalog_prices.region_id and r.active)
    )
  );

-- 5.3 catalog_products
drop policy if exists catalog_product_public on public.catalog_products;
drop policy if exists catalog_staff_read on public.catalog_products;
drop policy if exists inventory_product_read on public.catalog_products;
create policy catalog_product_anon_read on public.catalog_products
  for select to anon using (
    active and exists (select 1 from public.catalog_categories c where c.id = catalog_products.category_id and c.active)
  );
create policy catalog_product_auth_read on public.catalog_products
  for select to authenticated using (
    (select overback_private.catalog_manager())
    or (select overback_private.inventory_manager())
    or (active and exists (select 1 from public.catalog_categories c where c.id = catalog_products.category_id and c.active))
  );

-- 5.4 catalog_variants
drop policy if exists catalog_variant_public on public.catalog_variants;
drop policy if exists catalog_staff_read on public.catalog_variants;
drop policy if exists inventory_variant_read on public.catalog_variants;
create policy catalog_variant_anon_read on public.catalog_variants
  for select to anon using (
    active
    and exists (
      select 1 from public.catalog_products p
      join public.catalog_categories c on c.id = p.category_id
      where p.id = catalog_variants.product_id and p.active and c.active
    )
  );
create policy catalog_variant_auth_read on public.catalog_variants
  for select to authenticated using (
    (select overback_private.catalog_manager())
    or (select overback_private.inventory_manager())
    or (
      active
      and exists (
        select 1 from public.catalog_products p
        join public.catalog_categories c on c.id = p.category_id
        where p.id = catalog_variants.product_id and p.active and c.active
      )
    )
  );

-- 5.5 currencies
drop policy if exists currencies_enabled_read on public.currencies;
drop policy if exists catalog_staff_read on public.currencies;
create policy currencies_anon_read on public.currencies
  for select to anon using (enabled);
create policy currencies_auth_read on public.currencies
  for select to authenticated using (enabled or (select overback_private.catalog_manager()));

-- 5.6 current_exchange_rates
drop policy if exists catalog_rate_public on public.current_exchange_rates;
drop policy if exists catalog_staff_read on public.current_exchange_rates;
create policy catalog_rate_anon_read on public.current_exchange_rates
  for select to anon using (
    exists (select 1 from public.pricing_regions r where r.id = current_exchange_rates.region_id and r.active)
    and exists (select 1 from public.currencies c where c.code = current_exchange_rates.currency_code and c.enabled)
  );
create policy catalog_rate_auth_read on public.current_exchange_rates
  for select to authenticated using (
    (select overback_private.catalog_manager())
    or (
      exists (select 1 from public.pricing_regions r where r.id = current_exchange_rates.region_id and r.active)
      and exists (select 1 from public.currencies c where c.code = current_exchange_rates.currency_code and c.enabled)
    )
  );

-- 5.7 customer_orders
drop policy if exists orders_own_read on public.customer_orders;
drop policy if exists orders_staff_read on public.customer_orders;
create policy orders_auth_read on public.customer_orders
  for select to authenticated using (
    (select overback_private.order_manager())
    or (customer_id = (select auth.uid()) and (select overback_private.checkout_customer()))
  );

-- 5.8 delivery_areas
drop policy if exists delivery_public_read on public.delivery_areas;
drop policy if exists delivery_staff_read on public.delivery_areas;
create policy delivery_anon_read on public.delivery_areas
  for select to anon using (
    active and exists (select 1 from public.pricing_regions r where r.id = delivery_areas.region_id and r.active)
  );
create policy delivery_auth_read on public.delivery_areas
  for select to authenticated using (
    (select overback_private.catalog_manager())
    or (active and exists (select 1 from public.pricing_regions r where r.id = delivery_areas.region_id and r.active))
  );

-- 5.9 delivery_assignments
drop policy if exists delivery_assignments_courier_read on public.delivery_assignments;
drop policy if exists delivery_assignments_manager_read on public.delivery_assignments;
create policy delivery_assignments_auth_read on public.delivery_assignments
  for select to authenticated using (
    (select overback_private.order_manager())
    or (courier_id = (select auth.uid()) and (select overback_private.courier_access()))
  );

-- 5.10 home_banners (SELECT, INSERT, UPDATE — banner_manager() already includes owner/admin/content)
drop policy if exists home_banners_public_read on public.home_banners;
drop policy if exists home_banners_specialist_read on public.home_banners;
drop policy if exists home_banners_staff_read on public.home_banners;
drop policy if exists home_banners_staff_insert on public.home_banners;
drop policy if exists home_banners_staff_update on public.home_banners;

create policy home_banners_anon_read on public.home_banners
  for select to anon using (
    active
    and (starts_at is null or starts_at <= now())
    and (ends_at is null or ends_at > now())
    and (region_id is null or exists (select 1 from public.pricing_regions r where r.id = home_banners.region_id and r.active))
    and (target_kind <> 'category' or exists (select 1 from public.catalog_categories c where c.id = home_banners.category_id and c.active))
    and (target_kind <> 'product' or exists (
      select 1 from public.catalog_products p
      join public.catalog_categories c on c.id = p.category_id
      where p.id = home_banners.product_id and p.active and c.active
    ))
  );
create policy home_banners_auth_read on public.home_banners
  for select to authenticated using (
    (select overback_private.banner_manager())
    or (
      active
      and (starts_at is null or starts_at <= now())
      and (ends_at is null or ends_at > now())
      and (region_id is null or exists (select 1 from public.pricing_regions r where r.id = home_banners.region_id and r.active))
      and (target_kind <> 'category' or exists (select 1 from public.catalog_categories c where c.id = home_banners.category_id and c.active))
      and (target_kind <> 'product' or exists (
        select 1 from public.catalog_products p
        join public.catalog_categories c on c.id = p.category_id
        where p.id = home_banners.product_id and p.active and c.active
      ))
    )
  );

-- 5.11 order_transfers
drop policy if exists transfer_owner_read on public.order_transfers;
drop policy if exists transfer_staff_read on public.order_transfers;
create policy transfer_auth_read on public.order_transfers
  for select to authenticated using (
    (select overback_private.payment_manager())
    or (
      (select overback_private.checkout_customer())
      and exists (
        select 1 from public.customer_orders o
        where o.id = order_transfers.order_id and o.customer_id = (select auth.uid())
      )
    )
  );

-- 5.12 payment_destinations
drop policy if exists payment_destination_customer_read on public.payment_destinations;
drop policy if exists payment_destination_staff_read on public.payment_destinations;
create policy payment_destination_auth_read on public.payment_destinations
  for select to authenticated using (
    (select overback_private.payment_manager())
    or (
      (select overback_private.checkout_customer())
      and active
      and exists (select 1 from public.currencies c where c.code = payment_destinations.currency_code and c.enabled)
      and (region_id is null or exists (select 1 from public.pricing_regions r where r.id = payment_destinations.region_id and r.active))
    )
  );

-- 5.13 pricing_regions
drop policy if exists pricing_regions_active_read on public.pricing_regions;
drop policy if exists catalog_staff_read on public.pricing_regions;
create policy pricing_regions_anon_read on public.pricing_regions
  for select to anon using (active);
create policy pricing_regions_auth_read on public.pricing_regions
  for select to authenticated using (active or (select overback_private.catalog_manager()));

-- 6. Covering indexes for all unindexed foreign keys (57 existing + 2 from new migrations)
create index if not exists idx_fk_coupon_live_approvals_approved_by on overback_private.coupon_live_approvals (approved_by);
create index if not exists idx_fk_coupon_order_redemptions_campaign_id on overback_private.coupon_order_redemptions (campaign_id);
create index if not exists idx_fk_coupon_order_redemptions_customer_id on overback_private.coupon_order_redemptions (customer_id);
create index if not exists idx_fk_courier_collections_courier_id on overback_private.courier_collections (courier_id);
create index if not exists idx_fk_courier_collections_currency_code on overback_private.courier_collections (currency_code);
create index if not exists idx_fk_courier_settlement_postings_subaccount_id on overback_private.courier_settlement_postings (subaccount_id);
create index if not exists idx_fk_customer_address_defaults_address_id on overback_private.customer_address_defaults (address_id);
create index if not exists idx_fk_customer_address_defaults_region_id on overback_private.customer_address_defaults (region_id);
create index if not exists idx_fk_customer_exchanges_customer_id on overback_private.customer_exchanges (customer_id);
create index if not exists idx_fk_customer_returns_currency_code on overback_private.customer_returns (currency_code);
create index if not exists idx_fk_customer_returns_rate_id on overback_private.customer_returns (rate_id);
create index if not exists idx_fk_delivery_assignment_events_order_id on overback_private.delivery_assignment_events (order_id);
create index if not exists idx_fk_delivery_outcomes_courier_id on overback_private.delivery_outcomes (courier_id);
create index if not exists idx_fk_exchange_rate_history_currency_code on overback_private.exchange_rate_history (currency_code);
create index if not exists idx_fk_exchange_replacements_linked_by on overback_private.exchange_replacements (linked_by);
create index if not exists idx_fk_expense_vouchers_account_id on overback_private.expense_vouchers (account_id);
create index if not exists idx_fk_finance_destination_links_subaccount_id on overback_private.finance_destination_links (subaccount_id);
create index if not exists idx_fk_finance_subaccounts_control_code on overback_private.finance_subaccounts (control_code);
create index if not exists idx_fk_finance_subaccounts_currency_code on overback_private.finance_subaccounts (currency_code);
create index if not exists idx_fk_finance_subledger_lines_currency_code on overback_private.finance_subledger_lines (currency_code);
create index if not exists idx_fk_finance_subledger_lines_rate_id on overback_private.finance_subledger_lines (rate_id);
create index if not exists idx_fk_order_stock_issue_lines_lot_id on overback_private.order_stock_issue_lines (lot_id);
create index if not exists idx_fk_order_stock_issue_lines_variant_id on overback_private.order_stock_issue_lines (variant_id);
create index if not exists idx_fk_order_stock_issues_courier_id on overback_private.order_stock_issues (courier_id);
create index if not exists idx_fk_partial_return_lines_variant_id on overback_private.partial_return_lines (variant_id);
create index if not exists idx_fk_pickup_orders_region_id on overback_private.pickup_orders (region_id);
create index if not exists idx_fk_pos_sale_lots_lot_id on overback_private.pos_sale_lots (lot_id);
create index if not exists idx_fk_pos_sale_lots_variant_id on overback_private.pos_sale_lots (variant_id);
create index if not exists idx_fk_pos_sales_cash_account_id on overback_private.pos_sales (cash_account_id);
create index if not exists idx_fk_pos_sales_currency_code on overback_private.pos_sales (currency_code);
create index if not exists idx_fk_pos_sales_region_id on overback_private.pos_sales (region_id);
create index if not exists idx_fk_product_review_decisions_actor_id on overback_private.product_review_decisions (actor_id);
create index if not exists idx_fk_purchase_plan_cost_revisions_prior_rev on overback_private.purchase_plan_cost_revisions (prior_revision);
create index if not exists idx_fk_purchase_plan_lines_variant_id on overback_private.purchase_plan_lines (variant_id);
create index if not exists idx_fk_purchase_plans_supplier_id on overback_private.purchase_plans (supplier_id);
create index if not exists idx_fk_store_page_drafts_slug_revision on overback_private.store_page_drafts (slug, revision_id);
create index if not exists idx_fk_store_page_pub_events_actor_id on overback_private.store_page_publication_events (actor_id);
create index if not exists idx_fk_store_page_pub_events_slug_revision on overback_private.store_page_publication_events (slug, revision_id);
create index if not exists idx_fk_store_page_revisions_author_id on overback_private.store_page_revisions (author_id);
create index if not exists idx_fk_support_messages_actor_id on overback_private.support_messages (actor_id);
create index if not exists idx_fk_support_tickets_order_id on overback_private.support_tickets (order_id);
create index if not exists idx_fk_current_exchange_rates_currency_code on public.current_exchange_rates (currency_code);
create index if not exists idx_fk_current_exchange_rates_rate_id on public.current_exchange_rates (rate_id);
create index if not exists idx_fk_customer_addresses_area_id on public.customer_addresses (area_id);
create index if not exists idx_fk_customer_order_lines_variant_id on public.customer_order_lines (variant_id);
create index if not exists idx_fk_customer_orders_currency_code on public.customer_orders (currency_code);
create index if not exists idx_fk_customer_orders_region_id on public.customer_orders (region_id);
create index if not exists idx_fk_home_banners_category_id on public.home_banners (category_id);
create index if not exists idx_fk_home_banners_product_id on public.home_banners (product_id);
create index if not exists idx_fk_home_banners_region_id on public.home_banners (region_id);
create index if not exists idx_fk_home_product_sections_category_id on public.home_product_sections (category_id);
create index if not exists idx_fk_home_product_sections_region_id on public.home_product_sections (region_id);
create index if not exists idx_fk_inventory_movements_receipt_id on public.inventory_movements (receipt_id);
create index if not exists idx_fk_order_transfers_currency_code on public.order_transfers (currency_code);
create index if not exists idx_fk_order_transfers_destination_id on public.order_transfers (destination_id);
create index if not exists idx_fk_payment_destinations_currency_code on public.payment_destinations (currency_code);
create index if not exists idx_fk_payment_destinations_region_id on public.payment_destinations (region_id);
create index if not exists idx_fk_promotion_campaigns_region_id on public.promotion_campaigns (region_id);
create index if not exists idx_fk_store_information_pages_slug_rev on public.store_information_pages (slug, revision_id);
