#!/usr/bin/env bash
set -euo pipefail
# Disposable local CI cluster only; no hosted credentials or inherited connection parameters.
export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGDATABASE=overback_accounting_qa PGPASSWORD=overback_local_qa
unset PGHOSTADDR PGSERVICE PGSERVICEFILE PGOPTIONS
cd "$(git rev-parse --show-toplevel)"
export QA_CUTOVER_DIR
QA_CUTOVER_DIR="$(mktemp -d)"
a_pid= b_pid= c_pid= created=0 roles_owned=0
cleanup(){
 touch "$QA_CUTOVER_DIR/release"
 if [ -n "$a_pid" ]; then kill "$a_pid" 2>/dev/null || true; wait "$a_pid" 2>/dev/null || true; fi
 if [ -n "$b_pid" ]; then kill "$b_pid" 2>/dev/null || true; wait "$b_pid" 2>/dev/null || true; fi
 if [ -n "$c_pid" ]; then kill "$c_pid" 2>/dev/null || true; wait "$c_pid" 2>/dev/null || true; fi
 if [ "$created" = 1 ]; then psql -X -d postgres -v ON_ERROR_STOP=1 -c 'drop database overback_accounting_qa with (force)' || true; fi
 if [ "$roles_owned" = 1 ]; then psql -X -d postgres -v ON_ERROR_STOP=1 -c 'drop role if exists anon, authenticated, service_role' || true; fi
 rm -rf "$QA_CUTOVER_DIR"
}
trap cleanup EXIT
# Refuse to reuse any existing database or roles; never delete another fixture.
test "$(psql -XAt -d postgres -v ON_ERROR_STOP=1 -c "select count(*) from pg_database where datname='overback_accounting_qa'")" = 0
test "$(psql -XAt -d postgres -v ON_ERROR_STOP=1 -c "select count(*) from pg_roles where rolname in ('anon','authenticated','service_role')")" = 0
psql -X -d postgres -v ON_ERROR_STOP=1 -c 'create database overback_accounting_qa template template0'
created=1
roles_owned=1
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
 -f supabase/migrations/20261205232602_stage_08c_cod_orders.sql \
 -f supabase/migrations/20261205234543_stage_05_product_content.sql \
 -f supabase/migrations/20261206002752_stage_15_home_banners.sql \
 -f supabase/tests/catalog-storage-local-bootstrap.sql \
 -f supabase/migrations/20261206004126_stage_15_public_media.sql \
 -f supabase/migrations/20261206110551_stage_09_manual_transfers.sql \
 -f supabase/migrations/20261206113927_stage_10a_order_preparation.sql \
 -f supabase/migrations/20261206113932_stage_10b_stock_dispatch.sql \
 -f supabase/migrations/20261206113936_stage_10c_courier_delivery.sql \
 -f supabase/migrations/20261206115615_stage_11a_accounting_ledger.sql \
 -f supabase/proposals/stage-11b1-finance-subaccounts.sql \
 -f supabase/proposals/stage-11b3-opening-approval.sql \
 -f supabase/proposals/stage-11b6-opening-posting.sql \
 -f supabase/proposals/stage-11b9-account-lifecycle.sql \
 -f supabase/proposals/stage-11c1-inventory-accounting.sql \
 -f supabase/proposals/stage-11c2-transfer-accounting.sql \
 -f supabase/proposals/stage-11c3-shipment-accounting.sql \
 -f supabase/proposals/stage-11c4-delivery-accounting.sql \
 -f supabase/proposals/stage-11c5-settlement-accounting.sql \
 -f supabase/migrations/20261207211204_stage_11e_deferred_accounting_permissions.sql \
 -f supabase/tests/stage-11e-deferred-accounting-permissions.sql \
 -f supabase/proposals/stage-11d1-owner-accounting-actions.sql \
 -f supabase/proposals/stage-11d2a-accounting-cutover.sql \
 -f supabase/proposals/stage-11d2b-owner-cutover.sql \
 -f supabase/tests/stage-11d2b-clean-ready-fixture.sql \
 -c 'commit'
# A enables the ledger but holds the transaction. B must actually wait for the accounting lock.
PGAPPNAME=overback-cutover-a timeout 40 psql -X -v ON_ERROR_STOP=1 >"$QA_CUTOVER_DIR/a.log" 2>&1 <<'SQL' &
begin;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $$declare p uuid;begin
 p:=(public.overback_accounting_readiness()->>'opening_proposal_id')::uuid;
 if not public.overback_enable_accounting(p) then raise exception 'race activation failed';end if;
end$$;
\! touch "$QA_CUTOVER_DIR/ready"
\! timeout 25 bash -c 'until test -f "$QA_CUTOVER_DIR/release"; do sleep 0.1; done'
commit;
SQL
a_pid=$!
for i in $(seq 1 100); do
 if test -f "$QA_CUTOVER_DIR/ready"; then break; fi
 if ! kill -0 "$a_pid" 2>/dev/null; then cat "$QA_CUTOVER_DIR/a.log"; exit 1; fi
 sleep 0.1
done
test -f "$QA_CUTOVER_DIR/ready" || { cat "$QA_CUTOVER_DIR/a.log"; exit 1; }
PGAPPNAME=overback-cutover-b timeout 40 psql -X -v ON_ERROR_STOP=1 >"$QA_CUTOVER_DIR/b.log" 2>&1 <<'SQL' &
begin;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare a uuid;q jsonb;r jsonb;o uuid;lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 select id into strict a from public.customer_addresses where active;
 q:=public.overback_checkout_quote(a,'YER',lines);
 r:=public.overback_reserve_checkout(gen_random_uuid(),a,'YER',lines,q);
 o:=public.overback_place_cod_order((r->>'hold_id')::uuid);
 if o is null then raise exception 'post-cutover order failed';end if;
end$$;
commit;
SQL
b_pid=$!
blocked=0
for i in $(seq 1 100); do
 if test "$(psql -XAt -v ON_ERROR_STOP=1 -c "select count(*) from pg_stat_activity where application_name='overback-cutover-b' and wait_event_type='Lock' and wait_event='advisory'")" = 1; then blocked=1; break; fi
 if ! kill -0 "$b_pid" 2>/dev/null; then break; fi
 sleep 0.1
done
touch "$QA_CUTOVER_DIR/release"
rc_a=0; rc_b=0
wait "$a_pid" || rc_a=$?
a_pid=
wait "$b_pid" || rc_b=$?
b_pid=
cat "$QA_CUTOVER_DIR/a.log" "$QA_CUTOVER_DIR/b.log"
test "$blocked" = 1 && test "$rc_a" = 0 && test "$rc_b" = 0
psql -X -v ON_ERROR_STOP=1 <<'SQL'
do $$begin
 if (select count(*) from overback_private.accounting_cutover)<>1 or (select count(*) from public.customer_orders)<>1 or (select count(*) from overback_private.ledger_journals)<>1 then raise exception 'cutover race count mismatch';end if;
 if (select coalesce(sum(stock_value_yer),0) from public.inventory_balances)<>(select coalesce(sum(debit_yer-credit_yer),0) from overback_private.ledger_lines where account_code='1200') then raise exception 'cutover race inventory mismatch';end if;
end$$;
SQL
echo 'Accounting cutover race passed: customer waited on activation, then exactly one COD order; no invented revenue.'

# Reuse the disposable cutover fixture: 13 physical units, one committed COD hold.
psql -X -v ON_ERROR_STOP=1 -c 'begin' \
 -f supabase/migrations/20261207220704_stage_12a_pos_cash_sale.sql \
 -c "update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090'" \
 -c 'commit'
rm -f "$QA_CUTOVER_DIR/ready" "$QA_CUTOVER_DIR/release"
# A posts eight units; B replays the same sale and attempts a distinct competing sale.
# C independently attempts an online hold of eight units with a pre-commit quote.
PGAPPNAME=overback-pos-a timeout 40 psql -X -v ON_ERROR_STOP=1 >"$QA_CUTOVER_DIR/pos-a.log" 2>&1 <<'SQL' &
begin isolation level read committed;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare q jsonb;a uuid;r uuid:='34050000-0000-4000-8000-000000000001';sid uuid:='12a00000-0000-4000-8000-000000000001';lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":8}]';begin
 select (v->>'id')::uuid into strict a from jsonb_array_elements(public.overback_pos_cash_options()->'accounts') v where v->>'currency_code'='SAR';
 q:=public.overback_pos_quote(r,'SAR',lines);
 if public.overback_post_pos_sale(sid,r,'SAR',lines,q,a,q->>'total_display') is distinct from sid then raise exception 'first POS sale failed';end if;
end$$;
\! touch "$QA_CUTOVER_DIR/ready"
\! timeout 25 bash -c 'until test -f "$QA_CUTOVER_DIR/release"; do sleep 0.1; done'
commit;
SQL
a_pid=$!
for i in $(seq 1 100); do
 if test -f "$QA_CUTOVER_DIR/ready"; then break; fi
 if ! kill -0 "$a_pid" 2>/dev/null; then cat "$QA_CUTOVER_DIR/pos-a.log"; exit 1; fi
 sleep 0.1
done
test -f "$QA_CUTOVER_DIR/ready" || { cat "$QA_CUTOVER_DIR/pos-a.log"; exit 1; }
PGAPPNAME=overback-pos-b timeout 40 psql -X -v ON_ERROR_STOP=1 >"$QA_CUTOVER_DIR/pos-b.log" 2>&1 <<'SQL' &
begin isolation level read committed;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare q jsonb;a uuid;r uuid:='34050000-0000-4000-8000-000000000001';sid uuid:='12a00000-0000-4000-8000-000000000001';lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":8}]';begin
 select (v->>'id')::uuid into strict a from jsonb_array_elements(public.overback_pos_cash_options()->'accounts') v where v->>'currency_code'='SAR';
 q:=public.overback_pos_quote(r,'SAR',lines);
 if public.overback_post_pos_sale(sid,r,'SAR',lines,q,a,q->>'total_display') is distinct from sid then raise exception 'concurrent exact POS replay failed';end if;
 begin
  perform public.overback_post_pos_sale('12a00000-0000-4000-8000-000000000002',r,'SAR',lines,q,a,q->>'total_display');
  raise exception 'concurrent POS oversell accepted';
 exception when invalid_parameter_value then if sqlerrm<>'insufficient_stock' then raise;end if;end;
end$$;
commit;
SQL
b_pid=$!
PGAPPNAME=overback-pos-c timeout 40 psql -X -v ON_ERROR_STOP=1 >"$QA_CUTOVER_DIR/pos-c.log" 2>&1 <<'SQL' &
begin isolation level read committed;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare a uuid;q jsonb;lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":8}]';begin
 select id into strict a from public.customer_addresses where active;
 q:=public.overback_checkout_quote(a,'YER',lines);
 begin
  perform public.overback_reserve_checkout('12a00000-0000-4000-8000-000000000003',a,'YER',lines,q);
  raise exception 'concurrent online oversell accepted';
 exception when invalid_parameter_value then if sqlerrm<>'insufficient_stock' then raise;end if;end;
 if public.overback_active_checkout() is not null then raise exception 'failed online hold left residue';end if;
end$$;
commit;
SQL
c_pid=$!
blocked=0
for i in $(seq 1 100); do
 if test "$(psql -XAt -v ON_ERROR_STOP=1 -c "select count(*) from pg_stat_activity where application_name in ('overback-pos-b','overback-pos-c') and wait_event_type='Lock' and wait_event='advisory'")" = 2; then blocked=1; break; fi
 if ! kill -0 "$b_pid" 2>/dev/null || ! kill -0 "$c_pid" 2>/dev/null; then break; fi
 sleep 0.1
done
touch "$QA_CUTOVER_DIR/release"
rc_a=0;rc_b=0;rc_c=0
wait "$a_pid" || rc_a=$?;a_pid=
wait "$b_pid" || rc_b=$?;b_pid=
wait "$c_pid" || rc_c=$?;c_pid=
cat "$QA_CUTOVER_DIR/pos-a.log" "$QA_CUTOVER_DIR/pos-b.log" "$QA_CUTOVER_DIR/pos-c.log"
test "$blocked" = 1 && test "$rc_a" = 0 && test "$rc_b" = 0 && test "$rc_c" = 0
psql -X -v ON_ERROR_STOP=1 <<'SQL'
do $$declare s overback_private.pos_sales%rowtype;b record;begin
 select * into strict s from overback_private.pos_sales;
 if s.id<>'12a00000-0000-4000-8000-000000000001' or s.amount<>800 or s.revenue_yer<>100000 or s.cost_yer<>960 then raise exception 'POS race amount mismatch';end if;
 if (select count(*) from overback_private.ledger_journals where source_type='pos_sale')<>1 or (select count(*) from public.customer_orders)<>1 or (select count(*) from overback_private.checkout_holds)<>1 then raise exception 'POS race source count mismatch';end if;
 if (select quantity from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030')<>5 or (select sum(quantity_delta) from public.inventory_movements where request_id=s.id)<>-8 then raise exception 'POS race stock mismatch';end if;
 if (select coalesce(sum(stock_value_yer),0) from public.inventory_balances)<>(select coalesce(sum(debit_yer-credit_yer),0) from overback_private.ledger_lines where account_code='1200') then raise exception 'POS race ledger stock mismatch';end if;
 select * into strict b from overback_private.finance_account_balance(s.cash_account_id);
 if b.original_balance<>800 or b.balance_yer<>100000 then raise exception 'POS race drawer mismatch';end if;
end$$;
SQL
echo 'POS race passed: exact retry posted once; competing POS and online holds rejected; stock and ledger reconciled.'

# Commit the same full lifecycle on the disposable local database after the race.
psql -X -v ON_ERROR_STOP=1 -c 'begin' \
 -f supabase/proposals/stage-12e1-manual-orders.sql \
 -f supabase/tests/stage-12e3-manual-order-lifecycle.sql \
 -c 'commit'
echo 'Manual lifecycle committed successfully in disposable QA database.'
