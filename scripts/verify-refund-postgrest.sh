#!/usr/bin/env bash
# This test owns its entire temporary cluster. No external database or payment provider.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
for tool in initdb pg_ctl psql openssl node curl postgrest; do command -v "$tool" >/dev/null; done
umask 077
D=$(mktemp -d /tmp/ob-refund.XXXXXXXX)
unset PGHOSTADDR PGSERVICE PGSERVICEFILE PGOPTIONS PGPASSWORD PGPORT
export PGHOST="$D" PGUSER=postgres PGDATABASE=postgres
cleanup(){
 if [[ -n "${pid:-}" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi
 if [[ -f "$D/data/postmaster.pid" ]]; then pg_ctl -D "$D/data" -m fast stop || return 1; fi
 if [[ "$D" == /tmp/ob-refund.???????? ]]; then rm -rf -- "$D"; fi
}
trap cleanup EXIT
initdb --no-locale --encoding=UTF8 -U postgres -D "$D/data" --auth-local=trust --auth-host=reject >"$D/init"
pg_ctl -D "$D/data" -l "$D/pglog" -o "-k $D -h '' -c jit=off" start
case "${1:-}" in
 partial-return)
  command -v python3 >/dev/null
  source scripts/commerce-fixture.sh partial-return
  args+=(-c 'create table public.qa_target as select id from qa_partial_online')
  test_file=scripts/partial-return-postgrest.cjs
  ;;
 '')
  source scripts/commerce-fixture.sh refund
  args+=(-f supabase/tests/corrected-transfer-fixture.sql
    -c "create table public.qa_target as select current_setting('qa.checkout_correction_order')::uuid as id")
  test_file=scripts/refund-postgrest.cjs
  ;;
 *) echo 'Expected no argument or partial-return' >&2; exit 2 ;;
esac
psql "${args[@]}" \
 -c commit > "$D/seed.log" 2>&1 || { tail -8 "$D/seed.log";exit 1; }
QA_ORDER=$(psql -XAt -c 'select id from public.qa_target')
PGRST_JWT_SECRET=$(openssl rand -hex 32)
export QA_ORDER PGRST_JWT_SECRET PGRST_SERVER_UNIX_SOCKET="$D/api.sock"
env -i PATH="$PATH" PGRST_DB_URI="postgresql://postgres@/postgres?host=$D" \
 PGRST_SERVER_UNIX_SOCKET="$D/api.sock" PGRST_SERVER_UNIX_SOCKET_MODE=600 \
 PGRST_DB_ANON_ROLE=anon PGRST_JWT_SECRET="$PGRST_JWT_SECRET" postgrest >"$D/api.log" 2>&1 &
pid=$!
for i in {1..30}; do
 if curl --noproxy '*' -fsS --unix-socket "$D/api.sock" http://localhost/ >/dev/null 2>&1;then break;fi
 sleep 0.4
done
node "$test_file"
