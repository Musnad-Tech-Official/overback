#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
# Only the disposable CI database, never a hosted connection.
export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGDATABASE=overback_qa PGPASSWORD=overback_local_qa
export LC_ALL=C
unset PGHOSTADDR PGSERVICE PGSERVICEFILE PGOPTIONS
# Replay committed migrations in version order (the hosted upgrade path), rather
# than inserting candidate SQL earlier in the historical migration sequence.
{ cat supabase/proposals/stage-12e1-manual-orders.sql; printf '\n\n'; cat supabase/proposals/stage-12e4-manual-transfer.sql; printf '\n\n'; cat supabase/proposals/stage-12e6-manual-transfer-options.sql; printf '\n\n'; cat supabase/proposals/stage-14e-discounted-order-pricing.sql; printf '\n\n'; cat supabase/proposals/stage-14f-coupon-hold-contract.sql; printf '\n\n'; cat supabase/proposals/stage-14g-coupon-order-conversion.sql; printf '\n\n'; cat supabase/proposals/stage-14h-live-coupon-contract.sql; printf '\n\n'; cat supabase/proposals/stage-14i-referral-attribution.sql; } | cmp - supabase/migrations/20261208190719_qualified_manual_orders_live_coupons_referrals.sql
cmp supabase/proposals/stage-13j-customer-exchanges.sql supabase/migrations/20261208193945_qualified_customer_exchanges.sql
{ cat supabase/proposals/stage-03c-account-deletion-requests.sql; printf '\n\n'; cat supabase/proposals/stage-15b-store-information.sql; } | cmp - supabase/migrations/20261208195420_qualified_privacy_requests_store_information.sql
cmp supabase/proposals/stage-15c-home-product-sections.sql supabase/migrations/20261208202514_qualified_home_product_sections.sql
cmp supabase/proposals/catalog-category-comparison.sql supabase/migrations/20261208223811_qualified_catalog_category_comparison.sql
{ cat supabase/proposals/stage-03d-own-account-sessions.sql; printf '\n'; cat supabase/proposals/stage-03f-account-erasure-preflight.sql; } | cmp - supabase/migrations/20261209111937_qualified_account_session_inventory_and_privacy_review.sql
{ cat supabase/proposals/stage-14j-automatic-coupon-selection.sql; printf '\n\n'; cat supabase/proposals/stage-14k-group-coupon-scope.sql; } | cmp - supabase/migrations/20261209113918_qualified_automatic_and_group_coupon_scope.sql
cmp supabase/proposals/stage-03e-verified-phone-customers.sql supabase/migrations/20261209114402_qualified_verified_phone_customer_access.sql
cmp supabase/proposals/dashboard-inventory-return-management.sql supabase/migrations/20261214190419_dashboard_inventory_return_management.sql
args=(-X -v ON_ERROR_STOP=1 -c begin
 -f supabase/tests/catalog-local-bootstrap.sql
 -f supabase/tests/catalog-storage-local-bootstrap.sql)
for migration in supabase/migrations/*.sql; do
 [[ "$migration" == "supabase/migrations/20261208190719_qualified_manual_orders_live_coupons_referrals.sql" ]] && continue
 [[ "$migration" == "supabase/migrations/20261208193945_qualified_customer_exchanges.sql" ]] && continue
 [[ "$migration" == "supabase/migrations/20261208195420_qualified_privacy_requests_store_information.sql" ]] && continue
 [[ "$migration" == "supabase/migrations/20261208202514_qualified_home_product_sections.sql" ]] && continue
 [[ "$migration" == "supabase/migrations/20261208223811_qualified_catalog_category_comparison.sql" ]] && continue
 [[ "$migration" == "supabase/migrations/20261209111937_qualified_account_session_inventory_and_privacy_review.sql" ]] && continue
 [[ "$migration" == "supabase/migrations/20261209113918_qualified_automatic_and_group_coupon_scope.sql" ]] && continue
 [[ "$migration" == "supabase/migrations/20261209114402_qualified_verified_phone_customer_access.sql" ]] && continue
 # Replayed as individual SQL contracts interleaved with behavioral regression tests below.
 [[ "$migration" == "supabase/migrations/20261214082737_qualified_catalog_closure_release.sql" ]] && continue
 [[ "$migration" == "supabase/migrations/20261214174937_guarded_banner_deletion.sql" ]] && continue
 [[ "$migration" == "supabase/migrations/20261214190419_dashboard_inventory_return_management.sql" ]] && continue
 [[ "$migration" == "supabase/migrations/20261217110000_receipt_review_snapshot.sql" ]] && continue
 # These contracts are replayed below around their legacy and upgraded fixtures.
 # Draft finance setup remains in the initial sequence. The other 17 use explicit positions.
 if [[ "$migration" == supabase/migrations/202612161910*.sql && "$migration" != *stage_11h_draft_account_setup.sql ]]; then
   grep -Fqx " -f $migration" "$0" || { echo "Missing staged migration: $migration" >&2; exit 1; }
   continue
 fi
 args+=(-f "$migration")
done
# Seed only after the full installed schema exists: the catalog fixture uses
# the later bulk-pricing RPC and inventory tests depend on its staff/price data.
# Create an accounted online order and POS sale before the installed upgrade.
# No fixture or migration is committed.
args+=(
 -f supabase/tests/stage-04-05-catalog-rollback.sql
 -f supabase/tests/stage-06-inventory-rollback.sql
 -f supabase/tests/stage-08-delivery-quote-rollback.sql
 -f supabase/tests/stage-11d2a-clean-cutover-rollback.sql
 -f supabase/tests/stage-11d2b-owner-cutover-rollback.sql
 -f supabase/tests/owner-expenses-rollback.sql
 -f supabase/tests/console-payment-method-rollback.sql
 -f supabase/tests/pickup-rollback.sql
 -f supabase/tests/stage-12a-pos-cash-sale-rollback.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/migrations/20261208190719_qualified_manual_orders_live_coupons_referrals.sql
 -f supabase/tests/stage-12e1-manual-orders-rollback.sql
 -f supabase/tests/stage-12e3-manual-order-lifecycle.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/tests/stage-12e4-manual-transfer-rollback.sql
 # Establish return policies through the authorized RPC and exercise manual delivery/refund.
 -f supabase/tests/stage-13a-delivered-returns-rollback.sql
 # Same verified second customer as the stage-13b fixture, without its unrelated orders.
 -f supabase/tests/hosted-commerce-upgrade-other-customer.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/tests/stage-14g-coupon-order-conversion-rollback.sql
 -f supabase/tests/stage-14h-coupon-transfer-lifecycle-rollback.sql
 -f supabase/tests/stage-14h-free-delivery-lifecycle-rollback.sql
 # Verify legacy online transfer and return behavior after both upgrades.
 -f supabase/tests/stage-11f-online-transfer-lifecycle.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/migrations/20261216191001_customer_short_referrals.sql
 -f supabase/tests/stage-14i-referral-attribution-rollback.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/migrations/20261208193945_qualified_customer_exchanges.sql
 -f supabase/tests/stage-13j-exchange-lifecycle-rollback.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/migrations/20261208195420_qualified_privacy_requests_store_information.sql
 -f supabase/tests/stage-03c-account-deletion-rollback.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/tests/stage-15b-store-information-rollback.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/migrations/20261208202514_qualified_home_product_sections.sql
 -f supabase/tests/stage-15c-home-product-sections-rollback.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/migrations/20261208223811_qualified_catalog_category_comparison.sql
 -f supabase/tests/catalog-category-comparison-rollback.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/migrations/20261209111937_qualified_account_session_inventory_and_privacy_review.sql
 -f supabase/migrations/20261209113918_qualified_automatic_and_group_coupon_scope.sql
 -f supabase/tests/stage-14j-automatic-coupon-selection-rollback.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/tests/stage-14k-group-coupon-scope-rollback.sql
 -f supabase/proposals/customer-concurrent-transfers.sql
 -f supabase/migrations/20261216191002_customer_order_timeline.sql
 -f supabase/tests/customer-concurrent-transfers-rollback.sql
 -f supabase/migrations/20261216191003_order_historical_media.sql
 -f supabase/tests/order-historical-media-rollback.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/tests/stage-03d-own-account-sessions-rollback.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/migrations/20261209114402_qualified_verified_phone_customer_access.sql
 -f supabase/tests/stage-03e-verified-phone-customers-rollback.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/tests/stage-03f-account-erasure-preflight-rollback.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/proposals/home-discovery-signals.sql
 -f supabase/tests/home-discovery-signals-rollback.sql
 -f supabase/proposals/product-detail-public-information.sql
 -f supabase/tests/product-detail-public-information-rollback.sql
 -f supabase/proposals/product-variant-presentation.sql
 -f supabase/tests/product-variant-presentation-rollback.sql
  -f supabase/proposals/home-product-sections-v2.sql
  -f supabase/tests/home-product-sections-v2-rollback.sql
 -f supabase/proposals/catalog-product-lifecycle.sql
 -f supabase/tests/catalog-product-lifecycle-rollback.sql
 -f supabase/proposals/catalog-product-summary.sql
 -f supabase/proposals/catalog-product-price-matrix.sql
 -f supabase/tests/catalog-workspace-rollback.sql
 -f supabase/proposals/catalog-product-option-builder.sql
 -f supabase/tests/catalog-product-option-builder-rollback.sql
 -f supabase/proposals/catalog-option-lifecycle.sql
 -f supabase/migrations/20261214174937_guarded_banner_deletion.sql
 -f supabase/tests/catalog-option-lifecycle-rollback.sql
 -f supabase/tests/guarded-banner-deletion-rollback.sql
 -f supabase/migrations/20261214190419_dashboard_inventory_return_management.sql
 -f supabase/tests/dashboard-inventory-return-management-rollback.sql
 -f supabase/proposals/catalog-custom-options.sql
 -f supabase/tests/catalog-custom-options-rollback.sql
 -f supabase/proposals/catalog-custom-import.sql
 -f supabase/tests/catalog-custom-import-rollback.sql
 -f supabase/proposals/catalog-custom-option-correction.sql
 -f supabase/tests/catalog-custom-option-correction-rollback.sql
 -f supabase/proposals/catalog-category-management.sql
 -f supabase/tests/catalog-category-management-rollback.sql
  -f supabase/proposals/catalog-search-relevance.sql
  -f supabase/tests/catalog-search-relevance-rollback.sql
  -f supabase/proposals/catalog-browse-v3.sql
  -f supabase/tests/catalog-browse-v3-rollback.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/migrations/20261216191004_customer_address_kinds.sql
 -f supabase/migrations/20261216191005_customer_support_images.sql
 -f supabase/migrations/20261216191006_customer_delivery_contact.sql
 -f supabase/migrations/20261216191007_customer_transfer_correction.sql
 -f supabase/migrations/20261216191008_receipt_verification_hash.sql
 -f supabase/migrations/20261217110000_receipt_review_snapshot.sql
 -f supabase/activation/require_receipt_hash.sql
 -f supabase/migrations/20261216191009_customer_payment_notifications.sql
 -f supabase/migrations/20261216191010_customer_notification_filtered_inbox.sql
 -f supabase/migrations/20261216191011_customer_order_display.sql
 -f supabase/migrations/20261216191012_store_public_preferences.sql
 -f supabase/tests/checkout-completion-rollback.sql
 -f supabase/tests/store-public-preferences-rollback.sql
 -c 'reset role; set constraints all immediate'
 # Push depends on the preceding payment notification proposal and verified phone auth.
 -f supabase/migrations/20261216191013_stage_17b_push_delivery.sql
 -f supabase/tests/stage-17b-push-delivery-rollback.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/migrations/20261216191014_customer_private_avatar.sql
 -f supabase/tests/customer-private-avatar-rollback.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/migrations/20261216191015_customer_password_capability.sql
 -f supabase/migrations/20261216191016_customer_avatar_privacy_review.sql
 -f supabase/tests/customer-account-completion-rollback.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/migrations/20261216191017_customer_support_conversation_summary.sql
 -f supabase/tests/customer-support-conversation-summary-rollback.sql
 -c "savepoint manage_test"
 -f supabase/tests/manage-item-rollback.sql
 -c "rollback to manage_test"
 -c rollback)
psql "${args[@]}"
echo 'Hosted-order migration replay and manual/coupon/legacy transfer regressions passed; rolled back.'
