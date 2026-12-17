#!/usr/bin/env bash
# Rehearse release candidates from the ordered migration stream. Local CI only.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGDATABASE=overback_qa PGPASSWORD=overback_local_qa LC_ALL=C
unset PGHOSTADDR PGSERVICE PGSERVICEFILE PGOPTIONS
source scripts/commerce-fixture.sh
args+=(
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
