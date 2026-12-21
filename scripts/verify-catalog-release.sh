#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
# Standalone exact release qualification; never connect to a hosted database.
export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGDATABASE=overback_qa PGPASSWORD=overback_local_qa LC_ALL=C
unset PGHOSTADDR PGSERVICE PGSERVICEFILE PGOPTIONS
proposals=(home-discovery-signals product-detail-public-information product-variant-presentation home-product-sections-v2 catalog-product-lifecycle catalog-product-summary catalog-product-price-matrix catalog-product-option-builder catalog-option-lifecycle catalog-custom-options catalog-custom-import catalog-custom-option-correction catalog-category-management catalog-search-relevance catalog-browse-v3)
{
 for i in "${!proposals[@]}"; do
  if [[ "$i" != 0 ]]; then printf '\n\n'; fi
  cat "supabase/proposals/${proposals[$i]}.sql"
 done
} | cmp - supabase/proposals/catalog-closure-release.sql
cmp supabase/proposals/catalog-closure-release.sql supabase/migrations/20261214082737_qualified_catalog_closure_release.sql
cmp supabase/proposals/dashboard-inventory-return-management.sql supabase/migrations/20261214190419_dashboard_inventory_return_management.sql
args=(-X -v ON_ERROR_STOP=1 -c begin -f supabase/tests/catalog-local-bootstrap.sql -f supabase/tests/catalog-storage-local-bootstrap.sql)
# This baseline matched all 67 hosted migration names on 2026-12-14.
# Refuse a changed baseline until the release candidate is reviewed against it.
migrations=(supabase/migrations/*.sql)
[[ "${#migrations[@]}" == 95 && "${migrations[94]}" == supabase/migrations/20261221003000_console_payment_method.sql && "${migrations[93]}" == supabase/migrations/20261220173500_manage_item.sql && "${migrations[92]}" == supabase/migrations/20261220153100_store_pickup.sql && "${migrations[91]}" == supabase/migrations/20261220153000_owner_operating_expenses.sql && "${migrations[90]}" == supabase/migrations/20261217110000_receipt_review_snapshot.sql && "${migrations[66]}" == supabase/migrations/20261209114402_qualified_verified_phone_customer_access.sql && "${migrations[67]}" == supabase/migrations/20261214082737_qualified_catalog_closure_release.sql && "${migrations[68]}" == supabase/migrations/20261214174937_guarded_banner_deletion.sql && "${migrations[69]}" == supabase/migrations/20261214190419_dashboard_inventory_return_management.sql && "${migrations[70]}" == supabase/migrations/20261216185000_order_confirmation_eligibility.sql ]]
for migration in "${migrations[@]:0:67}"; do args+=(-f "$migration"); done
args+=(-f supabase/tests/catalog-release-legacy-seed.sql
 -f supabase/migrations/20261214082737_qualified_catalog_closure_release.sql
 -f supabase/migrations/20261214174937_guarded_banner_deletion.sql
 -f supabase/migrations/20261214190419_dashboard_inventory_return_management.sql
 -f "${migrations[70]}"
 -f supabase/tests/catalog-release-contract-rollback.sql)
# Test all post-catalog changes on the legacy data, too.
for migration in "${migrations[@]:71}"; do args+=(-f "$migration"); done
args+=(-f supabase/tests/release-02-contracts.sql -c rollback)
psql "${args[@]}"
echo 'Exact catalog release replay over the hosted migration baseline passed; rolled back.'
