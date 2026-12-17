#!/usr/bin/env bash
set -euo pipefail
# Never consume a hosted connection string or arbitrary inherited database settings.
export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGDATABASE=overback_qa PGPASSWORD=overback_local_qa
unset PGHOSTADDR PGSERVICE PGSERVICEFILE PGOPTIONS
cd "$(git rev-parse --show-toplevel)"
export QA_RACE_DIR
QA_RACE_DIR="$(mktemp -d)"
a_pid= b_pid=
cleanup(){ touch "$QA_RACE_DIR/release"; if [ -n "$a_pid" ]; then kill "$a_pid" 2>/dev/null || true; fi; if [ -n "$b_pid" ]; then kill "$b_pid" 2>/dev/null || true; fi; rm -rf "$QA_RACE_DIR"; }
trap cleanup EXIT
# The preceding rollback tests leave the disposable DB empty; commit only local QA fixtures.
psql -X -v ON_ERROR_STOP=1 -c 'begin' \
 -f supabase/tests/catalog-local-bootstrap.sql \
 -f supabase/migrations/20261204204818_stage_03_auth_profiles_staff_rls.sql \
 -f supabase/migrations/20261205123655_stage_03_owner_staff_management_audit.sql \
 -f supabase/migrations/20261205221249_stage_04_05_catalog_regional_pricing.sql \
 -f supabase/migrations/20261207191710_stage_04b_bulk_pricing.sql \
 -f supabase/tests/stage-04-05-catalog-rollback.sql \
 -f supabase/migrations/20261205224633_stage_06_inventory.sql \
 -f supabase/tests/stage-06-inventory-rollback.sql \
 -f supabase/migrations/20261205230312_stage_08_delivery_quote.sql \
 -f supabase/tests/stage-08-delivery-quote-rollback.sql \
 -f supabase/migrations/20261205232558_stage_08b_reservations.sql \
 -f supabase/tests/stage-08b-race-fixture.sql -c 'commit'
# Two independent authenticated connections request 8 units each of the same 13.
# A holds its transaction open. B must actually block on A's lock before A commits.
PGAPPNAME=overback-race-a timeout 40 psql -X -v ON_ERROR_STOP=1 >"$QA_RACE_DIR/a.log" 2>&1 <<'SQL' &
begin isolation level read committed;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $test$ declare x record;r jsonb;begin
 select * into strict x from public.qa_checkout_race where user_id=auth.uid();
 r:=public.overback_reserve_checkout('39000000-0000-4000-8000-000000000011',x.address_id,'YER',x.lines,x.quote);
 if r->>'active' is distinct from 'true' then raise exception 'first reservation failed';end if;
end $test$;
\! touch "$QA_RACE_DIR/ready"
\! timeout 25 bash -c 'until test -f "$QA_RACE_DIR/release"; do sleep 0.1; done'
commit;
SQL
a_pid=$!
for i in $(seq 1 100); do
 if test -f "$QA_RACE_DIR/ready"; then break; fi
 if ! kill -0 "$a_pid" 2>/dev/null; then cat "$QA_RACE_DIR/a.log"; exit 1; fi
 sleep 0.1
done
test -f "$QA_RACE_DIR/ready" || { cat "$QA_RACE_DIR/a.log"; exit 1; }
PGAPPNAME=overback-race-b timeout 40 psql -X -v ON_ERROR_STOP=1 >"$QA_RACE_DIR/b.log" 2>&1 <<'SQL' &
begin isolation level read committed;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $test$ declare x record;begin
 select * into strict x from public.qa_checkout_race where user_id=auth.uid();
 begin
  perform public.overback_reserve_checkout('39000000-0000-4000-8000-000000000012',x.address_id,'YER',x.lines,x.quote);
  raise exception 'concurrent oversell accepted';
 exception when invalid_parameter_value then
  if sqlerrm<>'insufficient_stock' then raise;end if;
 end;
 if public.overback_active_checkout() is not null then raise exception 'failed hold left residue';end if;
end $test$;
commit;
SQL
b_pid=$!
blocked=0
for i in $(seq 1 100); do
 if test "$(psql -XAt -v ON_ERROR_STOP=1 -c "select count(*) from pg_stat_activity where application_name='overback-race-b' and wait_event_type='Lock'")" = 1; then blocked=1; break; fi
 if ! kill -0 "$b_pid" 2>/dev/null; then break; fi
 sleep 0.1
done
touch "$QA_RACE_DIR/release"
rc_a=0; rc_b=0
wait "$a_pid" || rc_a=$?
a_pid=
wait "$b_pid" || rc_b=$?
b_pid=
cat "$QA_RACE_DIR/a.log" "$QA_RACE_DIR/b.log"
test "$blocked" = 1 && test "$rc_a" = 0 && test "$rc_b" = 0
psql -X -v ON_ERROR_STOP=1 <<'SQL'
do $test$ begin
 if (select count(*) from overback_private.checkout_holds)<>1 or (select coalesce(sum(quantity),0) from overback_private.checkout_allocations)<>8 then raise exception 'race allocation mismatch';end if;
 if (select quantity from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030')<>13 then raise exception 'physical stock changed';end if;
end $test$;
SQL
echo 'Concurrent checkout race passed: B blocked on A, then insufficient_stock; only 8 of 13 held.'
