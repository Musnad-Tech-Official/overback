#!/usr/bin/env bash
# Rehearse pending features on the exact installed baseline. Local CI only.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGDATABASE=overback_qa PGPASSWORD=overback_local_qa LC_ALL=C
unset PGHOSTADDR PGSERVICE PGSERVICEFILE PGOPTIONS
features=(
 stage-11h-draft-account-setup customer-short-referrals customer-order-timeline
 customer-address-kinds customer-support-images customer-delivery-contact
 customer-transfer-correction receipt-verification-hash customer-payment-notifications
 customer-notification-filtered-inbox customer-order-display store-public-preferences
 stage-17b-push-delivery customer-private-avatar customer-password-capability
 customer-avatar-privacy-review customer-support-conversation-summary
)
args=(-X -v ON_ERROR_STOP=1 -c begin -f supabase/tests/catalog-local-bootstrap.sql -f supabase/tests/catalog-storage-local-bootstrap.sql)
for migration in supabase/migrations/*.sql; do args+=(-f "$migration"); done
for feature in "${features[@]}"; do args+=(-f "supabase/proposals/$feature.sql"); done
psql "${args[@]}" -f supabase/tests/feature-contracts-rollback.sql -c rollback
echo 'Feature contract replay passed and rolled back.'
