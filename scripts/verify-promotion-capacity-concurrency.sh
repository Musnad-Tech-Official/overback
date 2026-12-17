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
# Reuse the committed disposable reservation race fixtures; do not run against a hosted database.
psql -X -v ON_ERROR_STOP=1 -c 'begin' \
 -f supabase/migrations/20261205232602_stage_08c_cod_orders.sql \
 -f supabase/migrations/20261207211213_stage_14a_promotion_drafts.sql \
 -f supabase/migrations/20261207211216_stage_14b_promotion_allocation.sql \
 -f supabase/proposals/stage-14c-promotion-capacity-trials.sql \
 -f supabase/tests/stage-14c-capacity-race-fixture.sql -c 'commit'
PGAPPNAME=overback-promo-a timeout 40 psql -X -v ON_ERROR_STOP=1 >"$QA_RACE_DIR/a.log" 2>&1 <<'SQL' &
begin isolation level read committed;
do $test$ declare p jsonb;begin
 p:=overback_private.trial_promotion_capacity('38000000-0000-4000-8000-000000000010','41400000-0000-4000-8000-000000000011','41400000-0000-4000-8000-000000000001','QARACE');
 if p->>'simulation_only' is distinct from 'true' then raise exception 'first trial failed';end if;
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
PGAPPNAME=overback-promo-b timeout 40 psql -X -v ON_ERROR_STOP=1 >"$QA_RACE_DIR/b.log" 2>&1 <<'SQL' &
begin isolation level read committed;
do $test$ begin
 begin
  perform overback_private.trial_promotion_capacity('38000000-0000-4000-8000-000000000020','41400000-0000-4000-8000-000000000012','41400000-0000-4000-8000-000000000001','QARACE');
  raise exception 'concurrent coupon capacity exceeded';
 exception when invalid_parameter_value then
  if sqlerrm<>'promotion_capacity_exhausted' then raise;end if;
 end;
 if exists(select 1 from overback_private.promotion_capacity_trials where hold_id='41400000-0000-4000-8000-000000000012') then raise exception 'failed trial residue';end if;
end $test$;
commit;
SQL
b_pid=$!
blocked=0
for i in $(seq 1 100); do
 if test "$(psql -XAt -v ON_ERROR_STOP=1 -c "select count(*) from pg_stat_activity where application_name='overback-promo-b' and wait_event_type='Lock' and cardinality(pg_blocking_pids(pid))>0")" = 1; then blocked=1; break; fi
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
test "$blocked" = 1 && test "$rc_a" = 0 && test "$rc_b" = 0 || exit 1
psql -X -v ON_ERROR_STOP=1 <<'SQL'
do $test$ begin
 if (select count(*) from overback_private.promotion_capacity_trials)<>1 then raise exception 'capacity exceeded';end if;
 update overback_private.checkout_holds set released_at=clock_timestamp() where id='41400000-0000-4000-8000-000000000011';
 perform overback_private.trial_promotion_capacity('38000000-0000-4000-8000-000000000020','41400000-0000-4000-8000-000000000012','41400000-0000-4000-8000-000000000001','QARACE');
 if (select count(*) from overback_private.promotion_capacity_trials t join overback_private.checkout_holds h on h.id=t.hold_id where h.released_at is null and h.converted_at is null and t.expires_at>clock_timestamp())<>1 then raise exception 'capacity not reclaimed';end if;
 if exists(select 1 from public.customer_orders) then raise exception 'shadow trial placed order';end if;
 if (select quantity from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030')<>13 then raise exception 'physical stock changed';end if;
end $test$;
SQL
echo 'Concurrent promotion trial: B blocked, then capacity exhausted; release permits B. No actual redemption.'
