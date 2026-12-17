# Shared psql arguments only. The caller must select a disposable database.
args=(-X -v ON_ERROR_STOP=1 -c begin -f supabase/tests/catalog-local-bootstrap.sql -f supabase/tests/catalog-storage-local-bootstrap.sql)
# A local replay of the recorded baseline deliberately excludes later contracts.
if [[ "${1:-}" == delivery-baseline ]]; then
 for migration in supabase/migrations/*.sql; do
  [[ "${migration##*/}" > 20261214190419_dashboard_inventory_return_management.sql ]] && break
  args+=(-f "$migration")
 done
else
 for migration in supabase/migrations/*.sql; do args+=(-f "$migration"); done
 contracts=$(node scripts/check-application-contracts.mjs)
 args+=(-c "$contracts" -f supabase/tests/release-02-contracts.sql)
fi
args+=(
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
)
if [[ "${1:-}" == delivery* ]]; then
 args+=(-f supabase/tests/cod-dispatched-fixture.sql
  -c "create table public.qa_target as select id,current_setting('qa.manual_lifecycle_drawer')::uuid as drawer from qa_partial_online")
 return 0
fi
args+=(
 -f supabase/tests/stage-13a-delivered-returns-rollback.sql
 -f supabase/tests/stage-13b-customer-returns-rollback.sql
 -f supabase/tests/stage-11f-online-transfer-lifecycle.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/tests/stage-13c-failed-prepaid-refunds-rollback.sql
 -f supabase/tests/stage-13d-own-failed-refunds-rollback.sql
 -f supabase/tests/stage-13e-prepaid-cancellation-rollback.sql
)
if [[ "${1:-}" == partial-return ]]; then
 args+=(-f supabase/tests/partial-return-fixture.sql)
 return 0
fi
args+=(
 -f supabase/tests/stage-13f-partial-returns-rollback.sql
 -f supabase/tests/stage-13g-pos-returns-rollback.sql
 -f supabase/tests/stage-13i-pos-partial-returns-rollback.sql
 -c 'reset role; set constraints all immediate'
 -f supabase/activation/require_receipt_hash.sql
 -c 'set local qa.single_transfer=on'
)
