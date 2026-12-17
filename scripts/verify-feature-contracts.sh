#!/usr/bin/env bash
# Rehearse release candidates from the ordered migration stream. Local CI only.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGDATABASE=overback_qa PGPASSWORD=overback_local_qa LC_ALL=C
unset PGHOSTADDR PGSERVICE PGSERVICEFILE PGOPTIONS
args=(-X -v ON_ERROR_STOP=1 -c begin -f supabase/tests/catalog-local-bootstrap.sql -f supabase/tests/catalog-storage-local-bootstrap.sql)
for migration in supabase/migrations/*.sql; do args+=(-f "$migration"); done
contracts=$(node scripts/check-application-contracts.mjs)
args+=(-c "$contracts")
# The release must provide the full contract from migrations alone.
# Keep enforcement out of the compatibility phase, then test the explicit cutover.
args+=(
 -f supabase/tests/release-02-contracts.sql
 -f supabase/tests/stage-04-05-catalog-rollback.sql
 -f supabase/tests/stage-06-inventory-rollback.sql
 -f supabase/tests/stage-08-delivery-quote-rollback.sql
 -f supabase/tests/stage-11d2a-clean-cutover-rollback.sql
 -f supabase/tests/stage-11d2b-owner-cutover-rollback.sql
 -f supabase/tests/stage-11f-online-customer-lifecycle.sql
 -f supabase/tests/stage-12a-pos-cash-sale-rollback.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/tests/stage-12e1-manual-orders-rollback.sql
 -f supabase/tests/stage-12e3-manual-order-lifecycle.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/tests/stage-12e4-manual-transfer-rollback.sql
 -f supabase/tests/stage-13a-delivered-returns-rollback.sql
 -f supabase/tests/stage-13b-customer-returns-rollback.sql
 -f supabase/tests/stage-11f-online-transfer-lifecycle.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/tests/stage-13c-failed-prepaid-refunds-rollback.sql
 -f supabase/tests/stage-13d-own-failed-refunds-rollback.sql
 -f supabase/tests/stage-13e-prepaid-cancellation-rollback.sql
 -f supabase/tests/stage-13f-partial-returns-rollback.sql
 -f supabase/tests/stage-13g-pos-returns-rollback.sql
 -f supabase/tests/stage-13i-pos-partial-returns-rollback.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/activation/require_receipt_hash.sql
 -c 'set local qa.single_transfer=on'
 -f supabase/tests/checkout-completion-rollback.sql
 # Separate candidate policy, applied only in this disposable transaction.
 -c 'savepoint multi_policy; set local qa.single_transfer=off'
 -f supabase/proposals/customer-concurrent-transfers.sql
 -f supabase/tests/customer-concurrent-transfers-rollback.sql
 -f supabase/tests/checkout-completion-rollback.sql
 -c 'rollback to savepoint multi_policy; release savepoint multi_policy'
)
psql "${args[@]}" -f supabase/tests/feature-contracts-rollback.sql -c rollback
echo 'Feature contract replay passed and rolled back.'
