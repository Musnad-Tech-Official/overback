const { adapter } = require('./local-postgrest.cjs');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const sql = (query) =>
  execFileSync('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1', '-c', query], { encoding: 'utf8' }).trim();
(async () => {
  const {
    loadMyPartialOptions,
    loadMyReturnSummaries,
    requestMyPartialReturn,
    loadCustomerReturns,
    changeCustomerReturn,
    loadPartialReturnDetails,
    inspectPartialReturn,
  } = await import('../packages/api/index.ts');
  const staffId = '34050000-0000-4000-8000-000000000090',
    staff = adapter(staffId);
  const buyer = adapter('38000000-0000-4000-8000-000000000010');
  const other = adapter('13b00000-0000-4000-8000-000000000020');
  const order = process.env.QA_ORDER;
  assert.match(order, /^[a-f0-9-]{36}$/);
  const role = (name) =>
    sql("update public.staff_memberships set role='" + name + "' where user_id='" + staffId + "'");
  const stock = () =>
    Number(
      sql(
        "select quantity from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030'",
      ),
    );
  const baseline = stock();
  const summary = async () => (await loadMyReturnSummaries(buyer, [order]))[0];
  const queue = async () =>
    (await loadCustomerReturns(staff, 0, false)).rows.find((r) => r.order_id === order);
  const options = await loadMyPartialOptions(buyer, order);
  assert.equal(options.length, 1);
  assert.equal(options[0].quantity, 3);
  assert.match(options[0].unit_display, /^100(\.0+)?$/);
  assert.equal((await summary()).eligible, true);
  assert.deepEqual(await loadMyPartialOptions(other, order), []);
  const request = (actor, n) =>
    requestMyPartialReturn(actor, order, 'QA two returned', [
      { variant_id: options[0].variant_id, quantity: n },
    ]);
  await assert.rejects(request(other, 2), /403 42501/);
  await assert.rejects(request(buyer, 4), /400 22023/);
  const id = await request(buyer, 2);
  assert.equal(await request(buyer, 2), id);
  await assert.rejects(request(buyer, 1), /400 22023/);
  assert.equal((await summary()).return_id, id);
  assert.deepEqual(await loadMyPartialOptions(buyer, order), []);
  assert.equal((await queue()).status, 'requested');
  console.log('PASS customer requests two of three, overage and cross-account blocked, retry preserved');
  const review = () => changeCustomerReturn(staff, id, 'approve', 'QA stock review');
  await assert.rejects(review(), /403 42501/);
  role('sales');
  const detail = async () => (await loadPartialReturnDetails(staff, [id]))[0];
  assert.equal((await detail()).lots.length, 0);
  assert.equal(await review(), 'approved');
  await assert.rejects(inspectPartialReturn(staff, id, 'QA not stock', []), /403 42501/);
  role('inventory');
  const { lots, lines } = await detail();
  assert.equal(lines[0].quantity, 2);
  assert.ok(lots.length > 0);
  const inspect = (quantity) =>
    inspectPartialReturn(staff, id, 'QA one resellable one damaged', [{ lot_id: lots[0].lot_id, quantity }]);
  await assert.rejects(inspect(3), /400 22023/);
  assert.equal(stock(), baseline);
  assert.equal(await inspect(1), 'received');
  assert.equal(await inspect(1), 'received');
  assert.equal(stock(), baseline + 1);
  console.log(
    'PASS sales approval, inventory-only inspection, one resellable and one damaged, stock restored once',
  );
  role('accountant');
  const row = await queue();
  assert.equal(row.status, 'received');
  assert.equal(row.currency_code, 'SAR');
  assert.match(row.refund_amount, /^200(\.0+)?$/);
  const refund = () =>
    changeCustomerReturn(staff, id, 'refund', 'QA payout', row.refund_account_id, 'QA-13F-PAYOUT');
  assert.equal(await refund(), 'refunded');
  assert.equal(await refund(), 'refunded');
  assert.equal((await summary()).status, 'refunded');
  assert.equal((await queue()).status, 'refunded');
  assert.equal(stock(), baseline + 1);
  assert.equal(
    sql(
      "select count(*) from overback_private.ledger_journals where source_id='" +
        id +
        "' and source_type='customer_refund'",
    ),
    '1',
  );
  console.log('PASS one SAR 200 refund, shipping excluded, both customer and accountant see final status');
  await require('./reconcile-reports.cjs')({staff, buyer, role, sql, order});
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
