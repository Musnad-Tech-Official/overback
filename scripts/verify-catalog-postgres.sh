#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
node scripts/test-barcode-label.mjs
# Keep the installed migration byte-identical to the individually qualified SQL contracts.
{ cat supabase/proposals/customer-shopping-state.sql; printf '\n\n'; cat supabase/proposals/customer-address-replacement.sql; printf '\n\n'; cat supabase/proposals/customer-notification-controls.sql; } | cmp - supabase/migrations/20261208120009_qualified_customer_shopping_addresses_notification_controls.sql
{ cat supabase/proposals/customer-review-controls.sql; printf '\n\n'; cat supabase/proposals/customer-support-archive.sql; } | cmp - supabase/migrations/20261208121122_qualified_customer_review_and_support_controls.sql
cmp supabase/proposals/customer-receipt-replacements.sql supabase/migrations/20261208122659_qualified_customer_receipt_replacements.sql
# Strictly local CI only. Never use a project/database URL from the environment.
export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGDATABASE=overback_qa PGPASSWORD=overback_local_qa
unset PGHOSTADDR PGSERVICE PGSERVICEFILE PGOPTIONS
if ! command -v psql >/dev/null; then
 sudo apt-get update -qq
 sudo apt-get install -y -qq --no-install-recommends postgresql-client
fi
for i in $(seq 1 30); do
 if pg_isready -q; then break;fi
 sleep 1
done
pg_isready -q
psql -X -v ON_ERROR_STOP=1 -c 'begin' \
 -f supabase/tests/catalog-local-bootstrap.sql \
 -f supabase/migrations/20261204204818_stage_03_auth_profiles_staff_rls.sql \
 -f supabase/migrations/20261205123655_stage_03_owner_staff_management_audit.sql \
 -f supabase/migrations/20261207191708_stage_03b_staff_applications.sql \
 -f supabase/tests/stage-03b-staff-applications-rollback.sql \
 -f supabase/migrations/20261205221249_stage_04_05_catalog_regional_pricing.sql \
 -f supabase/migrations/20261207191710_stage_04b_bulk_pricing.sql \
 -f supabase/tests/stage-04-05-catalog-rollback.sql \
 -f supabase/migrations/20261207191713_stage_05c_variant_attributes.sql \
 -f supabase/migrations/20261207192113_stage_05b_catalog_import.sql \
 -f supabase/tests/stage-05b-catalog-import-rollback.sql \
 -f supabase/migrations/20261205224633_stage_06_inventory.sql \
 -f supabase/migrations/20261207192116_stage_05e_attribute_search.sql \
 -f supabase/tests/stage-05c-variant-attributes-rollback.sql \
 -f supabase/tests/stage-06-inventory-rollback.sql \
 -f supabase/migrations/20261207202853_stage_06b_inventory_alerts.sql \
 -f supabase/tests/stage-06b-inventory-alerts-rollback.sql \
 -f supabase/migrations/20261207202856_stage_06c_receipt_details.sql \
 -f supabase/tests/stage-06c-receipt-details-rollback.sql \
 -f supabase/migrations/20261207202859_stage_06d_inventory_reconciliation.sql \
 -f supabase/tests/stage-06d-inventory-reconciliation-rollback.sql \
 -f supabase/migrations/20261207202901_stage_06e_purchase_plans.sql \
 -f supabase/tests/stage-06e-purchase-plans-rollback.sql \
 -f supabase/migrations/20261207202904_stage_06f_purchase_plan_receiving.sql \
 -f supabase/tests/stage-06f-purchase-plan-receiving-rollback.sql \
 -f supabase/migrations/20261207204605_stage_06g_purchase_plan_close.sql \
 -f supabase/tests/stage-06g-purchase-plan-close-rollback.sql \
 -f supabase/migrations/20261207204608_stage_06h_purchase_cost_revisions.sql \
 -f supabase/tests/stage-06h-purchase-cost-revisions-rollback.sql \
 -f supabase/migrations/20261205230312_stage_08_delivery_quote.sql \
 -f supabase/tests/stage-08-delivery-quote-rollback.sql \
 -f supabase/proposals/customer-shopping-state.sql \
 -f supabase/tests/customer-shopping-state-rollback.sql \
 -f supabase/migrations/20261205232558_stage_08b_reservations.sql \
 -f supabase/tests/stage-08b-reservations-rollback.sql \
 -f supabase/proposals/customer-address-replacement.sql \
 -f supabase/tests/customer-address-preferences-rollback.sql \
 -f supabase/migrations/20261205232602_stage_08c_cod_orders.sql \
 -f supabase/tests/stage-08c-cod-orders-rollback.sql \
 -f supabase/migrations/20261205234543_stage_05_product_content.sql \
 -f supabase/tests/stage-05-product-content-rollback.sql \
 -f supabase/migrations/20261206002752_stage_15_home_banners.sql \
 -f supabase/tests/stage-15-home-banners-rollback.sql \
 -f supabase/migrations/20261207211213_stage_14a_promotion_drafts.sql \
 -f supabase/tests/stage-14a-promotion-drafts-rollback.sql \
 -f supabase/migrations/20261207211216_stage_14b_promotion_allocation.sql \
 -f supabase/tests/stage-14b-promotion-allocation-rollback.sql \
 -f supabase/proposals/stage-14c-promotion-capacity-trials.sql \
 -f supabase/tests/stage-14c-promotion-capacity-trials-rollback.sql \
 -f supabase/migrations/20261207213716_stage_14d_coupon_preview.sql \
 -f supabase/tests/stage-14d-coupon-preview-rollback.sql \
 -f supabase/migrations/20261208184310_qualified_promotion_draft_restoration.sql \
 -f supabase/tests/promotion-draft-restoration-rollback.sql \
 -f supabase/proposals/stage-14e-discounted-order-pricing.sql \
 -f supabase/tests/stage-14e-discounted-order-pricing-rollback.sql \
 -f supabase/proposals/stage-14f-coupon-hold-contract.sql \
 -f supabase/tests/stage-14f-coupon-hold-contract-rollback.sql \
 -f supabase/migrations/20261207221852_stage_16c_support_tickets.sql \
 -f supabase/proposals/customer-support-archive.sql \
 -f supabase/tests/stage-16c-support-tickets-rollback.sql \
 -f supabase/migrations/20261207223707_stage_17a_notification_inbox.sql \
 -f supabase/proposals/customer-notification-controls.sql \
 -f supabase/migrations/20261207223710_stage_18a_order_operations_report.sql \
 -f supabase/migrations/20261216191100_store_overview.sql \
 -f supabase/tests/stage-17a-18a-operations-rollback.sql \
 -f supabase/tests/catalog-storage-local-bootstrap.sql \
 -f supabase/migrations/20261206004126_stage_15_public_media.sql \
 -f supabase/tests/stage-15-public-media-rollback.sql \
 -f supabase/migrations/20261206110551_stage_09_manual_transfers.sql \
 -f supabase/migrations/20261207205107_stage_09a_payment_logos.sql \
 -f supabase/proposals/customer-receipt-replacements.sql \
 -f supabase/migrations/20261216185000_order_confirmation_eligibility.sql \
 -f supabase/tests/stage-09-manual-transfers-rollback.sql \
 -f supabase/migrations/20261208184233_qualified_specialist_staff_roles.sql \
 -f supabase/tests/specialist-staff-roles-rollback.sql \
 -f supabase/migrations/20261206113927_stage_10a_order_preparation.sql \
 -f supabase/tests/stage-10a-order-preparation-rollback.sql \
 -f supabase/migrations/20261206113932_stage_10b_stock_dispatch.sql \
 -f supabase/tests/stage-10b-stock-dispatch-rollback.sql \
 -f supabase/migrations/20261206113936_stage_10c_courier_delivery.sql \
 -f supabase/tests/stage-10c-courier-delivery-rollback.sql \
 -f supabase/migrations/20261206115615_stage_11a_accounting_ledger.sql \
 -f supabase/tests/stage-11a-accounting-ledger-rollback.sql \
 -f supabase/proposals/stage-11b1-finance-subaccounts.sql \
 -f supabase/tests/stage-11b1-finance-subaccounts-rollback.sql \
 -f supabase/proposals/stage-11b3-opening-approval.sql \
 -f supabase/tests/stage-11b3-opening-approval-rollback.sql \
 -f supabase/proposals/stage-11b6-opening-posting.sql \
 -f supabase/proposals/stage-11b9-account-lifecycle.sql \
 -f supabase/tests/stage-11b6-opening-posting-rollback.sql \
 -f supabase/tests/stage-11b9-account-lifecycle-rollback.sql \
 -f supabase/migrations/20261208184229_qualified_payment_destination_safe_deletion.sql \
 -f supabase/tests/payment-destination-safe-deletion-rollback.sql \
 -f supabase/proposals/stage-11c1-inventory-accounting.sql \
 -f supabase/tests/stage-11c1-inventory-accounting-rollback.sql \
 -f supabase/proposals/stage-11c2-transfer-accounting.sql \
 -f supabase/tests/stage-11c2-transfer-accounting-rollback.sql \
 -f supabase/proposals/stage-11c3-shipment-accounting.sql \
 -f supabase/tests/stage-11c3-shipment-accounting-rollback.sql \
 -f supabase/proposals/stage-11c4-delivery-accounting.sql \
 -f supabase/tests/stage-11c4-delivery-accounting-rollback.sql \
 -f supabase/proposals/stage-11c5-settlement-accounting.sql \
 -f supabase/migrations/20261207211204_stage_11e_deferred_accounting_permissions.sql \
 -f supabase/tests/stage-11e-deferred-accounting-permissions.sql \
 -f supabase/tests/stage-11c5-settlement-accounting-rollback.sql \
 -f supabase/proposals/stage-11d1-owner-accounting-actions.sql \
 -f supabase/tests/stage-11d1-owner-accounting-actions-rollback.sql \
 -c 'rollback'
echo 'Local PostgreSQL catalog and inventory contract checks passed; rolled back.'

psql -X -v ON_ERROR_STOP=1 -c 'begin' \
 -f supabase/tests/catalog-local-bootstrap.sql \
 -f supabase/migrations/20261204204818_stage_03_auth_profiles_staff_rls.sql \
 -f supabase/migrations/20261205123655_stage_03_owner_staff_management_audit.sql \
 -f supabase/migrations/20261207191708_stage_03b_staff_applications.sql \
 -f supabase/migrations/20261205221249_stage_04_05_catalog_regional_pricing.sql \
 -f supabase/migrations/20261207191710_stage_04b_bulk_pricing.sql \
 -f supabase/tests/stage-04-05-catalog-rollback.sql \
 -f supabase/migrations/20261205224633_stage_06_inventory.sql \
 -f supabase/tests/stage-06-inventory-rollback.sql \
 -f supabase/migrations/20261205230312_stage_08_delivery_quote.sql \
 -f supabase/tests/stage-08-delivery-quote-rollback.sql \
 -f supabase/migrations/20261205232558_stage_08b_reservations.sql \
 -f supabase/migrations/20261205232602_stage_08c_cod_orders.sql \
 -f supabase/migrations/20261205234543_stage_05_product_content.sql \
 -f supabase/migrations/20261206002752_stage_15_home_banners.sql \
 -f supabase/tests/catalog-storage-local-bootstrap.sql \
 -f supabase/migrations/20261206004126_stage_15_public_media.sql \
 -f supabase/migrations/20261206110551_stage_09_manual_transfers.sql \
 -f supabase/migrations/20261207205107_stage_09a_payment_logos.sql \
 -f supabase/proposals/customer-receipt-replacements.sql \
 -f supabase/migrations/20261206113927_stage_10a_order_preparation.sql \
 -f supabase/migrations/20261206113932_stage_10b_stock_dispatch.sql \
 -f supabase/migrations/20261206113936_stage_10c_courier_delivery.sql \
 -f supabase/migrations/20261206115615_stage_11a_accounting_ledger.sql \
 -f supabase/migrations/20261206192140_stage_11_accounting_integration.sql \
 -f supabase/migrations/20261207211204_stage_11e_deferred_accounting_permissions.sql \
 -f supabase/tests/stage-11e-deferred-accounting-permissions.sql \
 -f supabase/migrations/20261207211207_stage_11f_customer_checkout_readiness.sql \
 -f supabase/migrations/20261216191000_stage_11h_draft_account_setup.sql \
 -f supabase/tests/stage-11h-draft-account-setup-rollback.sql \
 -f supabase/tests/stage-11d2a-clean-cutover-rollback.sql \
 -f supabase/tests/stage-11d2b-owner-cutover-rollback.sql \
 -f supabase/migrations/20261207223713_stage_18b_period_finance_report.sql \
 -f supabase/tests/stage-18b-period-finance-report-rollback.sql \
 -f supabase/migrations/20261207194057_stage_10d_courier_workspace.sql \
 -f supabase/migrations/20261207221849_stage_16a_verified_product_reviews.sql \
 -f supabase/proposals/customer-review-controls.sql \
 -f supabase/tests/stage-11f-online-customer-lifecycle.sql \
 -f supabase/migrations/20261207220704_stage_12a_pos_cash_sale.sql \
 -f supabase/tests/stage-12a-pos-cash-sale-rollback.sql \
 -f supabase/proposals/stage-12e1-manual-orders.sql \
 -f supabase/tests/stage-12e1-manual-orders-rollback.sql \
 -f supabase/tests/stage-12e3-manual-order-lifecycle.sql \
 -f supabase/proposals/stage-12e4-manual-transfer.sql \
 -f supabase/proposals/stage-12e6-manual-transfer-options.sql \
 -f supabase/tests/stage-12e4-manual-transfer-rollback.sql \
 -f supabase/migrations/20261207220709_stage_13a_delivered_returns.sql \
 -f supabase/tests/stage-13a-delivered-returns-rollback.sql \
 -f supabase/migrations/20261207220712_stage_13b_customer_returns.sql \
 -f supabase/tests/stage-13b-customer-returns-rollback.sql \
 -f supabase/migrations/20261207223710_stage_18a_order_operations_report.sql \
 -f supabase/migrations/20261216191100_store_overview.sql \
 -f supabase/tests/stage-11f-online-transfer-lifecycle.sql \
 -f supabase/migrations/20261207220718_stage_13c_failed_prepaid_refunds.sql \
 -f supabase/tests/stage-13c-failed-prepaid-refunds-rollback.sql \
 -f supabase/migrations/20261207220721_stage_13d_own_failed_refunds.sql \
 -f supabase/tests/stage-13d-own-failed-refunds-rollback.sql \
 -f supabase/migrations/20261207220725_stage_13e_prepaid_cancellation.sql \
 -f supabase/tests/stage-13e-prepaid-cancellation-rollback.sql \
 -f supabase/migrations/20261207220729_stage_13f_partial_returns.sql \
 -f supabase/migrations/20261207220732_stage_13h_own_partial_returns.sql \
 -f supabase/tests/stage-13f-partial-returns-rollback.sql \
 -f supabase/migrations/20261207221841_stage_13g_pos_returns.sql \
 -f supabase/tests/stage-13g-pos-returns-rollback.sql \
 -f supabase/migrations/20261207221845_stage_13i_pos_partial_returns.sql \
 -f supabase/tests/stage-13i-pos-partial-returns-rollback.sql \
 -f supabase/migrations/20261207211213_stage_14a_promotion_drafts.sql \
 -f supabase/migrations/20261207211216_stage_14b_promotion_allocation.sql \
 -f supabase/migrations/20261207213716_stage_14d_coupon_preview.sql \
 -f supabase/proposals/stage-14e-discounted-order-pricing.sql \
 -f supabase/proposals/stage-14f-coupon-hold-contract.sql \
 -f supabase/proposals/stage-14g-coupon-order-conversion.sql \
 -f supabase/tests/stage-14g-coupon-order-conversion-rollback.sql \
 -f supabase/proposals/stage-14h-live-coupon-contract.sql \
 -f supabase/tests/stage-14h-coupon-transfer-lifecycle-rollback.sql \
 -f supabase/migrations/20261207221835_stage_06i_supplier_returns.sql \
 -f supabase/tests/stage-06i-supplier-returns-rollback.sql \
 -f supabase/migrations/20261207221838_stage_11g_supplier_settlements.sql \
 -f supabase/tests/stage-11g-supplier-settlements-rollback.sql \
 -f supabase/migrations/20261207202901_stage_06e_purchase_plans.sql \
 -f supabase/migrations/20261207202904_stage_06f_purchase_plan_receiving.sql \
 -f supabase/migrations/20261207204605_stage_06g_purchase_plan_close.sql \
 -f supabase/migrations/20261207204608_stage_06h_purchase_cost_revisions.sql \
 -f supabase/migrations/20261207211210_stage_06j_purchase_plan_history.sql \
 -f supabase/tests/stage-06-11-purchase-to-settlement-rollback.sql \
 -f supabase/proposals/stage-03c-account-deletion-requests.sql \
 -f supabase/tests/stage-03c-account-deletion-rollback.sql \
 -c 'rollback'
echo 'Clean accounting cutover contract passed; rolled back.'

# Qualify the proposed commerce upgrade against the actual installed migration order.
# Push delivery and its unchanged regression run there, after payment notifications and phone auth.
bash scripts/verify-hosted-commerce-upgrade.sh

bash scripts/verify-catalog-release.sh
bash scripts/verify-feature-contracts.sh

bash scripts/verify-accounting-cutover-concurrency.sh
bash scripts/verify-reservation-concurrency.sh

# Shares only the disposable committed fixtures left by reservation race.
bash scripts/verify-promotion-capacity-concurrency.sh
