// Only called within the synthetic return fixture on the local disposable socket.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
function parseCsv(file) {
  // Read the bytes using an independent CSV implementation including UTF-8 and quoted fields.
  assert.ok(file.startsWith('\uFEFF'));
  return JSON.parse(
    execFileSync('python3', ['-c', 'import sys,csv,json;print(json.dumps(list(csv.reader(sys.stdin))))'], {
      input: file.slice(1),
      encoding: 'utf8',
    }),
  ).slice(1);
}
module.exports = async function reconcile({ staff, buyer, role, sql, order }) {
  const { loadTrialBalance, loadPeriodFinanceReport, loadOrderOperationsReport } = await import(
    '../packages/api/index.ts'
  );
  const { ledgerMicros } = await import('../packages/validation/index.ts');
  const { financeFile, orderFile } = await import('../apps/dashboard/src/lib/report-files.ts');
  const day = sql("select (now() at time zone 'Asia/Aden')::date");
  const total = await loadTrialBalance(staff);
  const report = await loadPeriodFinanceReport(staff, day, day);
  assert.equal(report.balanced, true);
  for (const [scope, actual] of [
    ['true', total],
    ["j.business_date=date '" + day + "'", report],
  ]) {
    assert.equal(
      actual.journal_count,
      sql('select count(*) from overback_private.ledger_journals j where ' + scope),
    );
    const values =
      sql(`select a.code,coalesce(sum(l.debit_yer) filter(where j.id is not null),0),coalesce(sum(l.credit_yer) filter(where j.id is not null),0)
      from overback_private.ledger_accounts a left join overback_private.ledger_lines l on a.code=l.account_code
      left join overback_private.ledger_journals j on l.journal_id=j.id and ${scope} group by a.code order by a.code`).split(
        '\n',
      );
    assert.equal(values.length, actual.accounts.length);
    let balance = 0n;
    for (const row of values) {
      const [code, d, c] = row.split('|');
      const v = actual.accounts.find((item) => item.code === code);
      assert.ok(v);
      assert.equal(ledgerMicros(v.debit_yer), ledgerMicros(d));
      assert.equal(ledgerMicros(v.credit_yer), ledgerMicros(c));
      assert.equal(ledgerMicros(v.balance_yer), ledgerMicros(d) - ledgerMicros(c));
      balance += ledgerMicros(v.balance_yer);
    }
    assert.equal(balance, 0n);
    console.log(
      'PASS',
      scope === 'true' ? 'Trial balance' : 'Period Asia/Aden ' + day,
      actual.journal_count,
      'journals',
      actual.accounts.length,
      'exact debit, credit and balance matches, net zero',
    );
  }
  const empty = await loadPeriodFinanceReport(staff, '2000-01-01', '2000-01-01');
  assert.ok(
    empty.accounts.every((x) => ledgerMicros(x.debit_yer) === 0n && ledgerMicros(x.credit_yer) === 0n),
  );
  assert.equal(empty.journal_count, '0');
  console.log('PASS empty period separated from all-time balances');
  for (const roleName of ['inventory', 'sales']) {
    role(roleName);
    for (const account of [buyer, staff]) {
      await assert.rejects(loadPeriodFinanceReport(account, day, day), /403 42501/);
      await assert.rejects(loadOrderOperationsReport(account, day, day), /403 42501/);
      await assert.rejects(loadTrialBalance(account), /403 42501/);
    }
  }
  console.log('PASS finance, trial and operations denied for customer, inventory and sales');
  role('owner');
  const operations = await loadOrderOperationsReport(staff, day, day);
  const groups = sql(
    `select currency_code,status,payment_method,count(*),sum(total_display) from public.customer_orders where (created_at at time zone 'Asia/Aden')::date=date '${day}' group by 1,2,3`,
  ).split('\n');
  assert.equal(operations.rows.length, groups.length);
  for (const line of groups) {
    const [currency, status, method, n, gross] = line.split('|');
    const row = operations.rows.find(
      (r) => r.currency_code === currency && r.status === status && r.payment_method === method,
    );
    assert.ok(row);
    assert.equal(row.order_count, n);
    assert.equal(ledgerMicros(row.gross_order_value), ledgerMicros(gross));
  }
  console.log('PASS operation groups by status, payment method, currency matched', operations.rows.length);
  const financeRows = parseCsv(financeFile(report));
  const active = report.accounts.filter(
    (a) => ledgerMicros(a.debit_yer) !== 0n || ledgerMicros(a.credit_yer) !== 0n,
  );
  assert.deepEqual(
    financeRows,
    active.map((a) => [
      day,
      day,
      'YER',
      a.code,
      a.name_ar,
      a.class,
      a.debit_yer,
      a.credit_yer,
      a.balance_yer,
    ]),
  );
  assert.deepEqual(parseCsv(financeFile(empty)), []);
  const { orderStatusLabels } = await import('../packages/api/index.ts');
  const orderRows = parseCsv(orderFile('orders', operations));
  assert.deepEqual(
    orderRows,
    operations.rows.map((x) => [
      day,
      day,
      x.currency_code,
      orderStatusLabels[x.status],
      x.payment_method === 'cash_on_delivery' ? 'دفع عند الاستلام' : 'تحويل يدوي',
      x.order_count,
      x.gross_order_value,
    ]),
  );
  const byCurrency = parseCsv(orderFile('order-summary', operations));
  const totals =
    sql(`select currency_code,count(*),count(*) filter(where status='delivered'),count(*) filter(where status='cancelled'),
  count(*) filter(where status not in ('delivered','cancelled')),count(*) filter(where payment_method='cash_on_delivery'),
  count(*) filter(where payment_method='manual_transfer'),sum(total_display),coalesce(sum(total_display) filter(where status='delivered'),0),
  coalesce(sum(total_display) filter(where status='cancelled'),0)
  from public.customer_orders where (created_at at time zone 'Asia/Aden')::date=date '${day}' group by currency_code`).split(
      '\n',
    );
  assert.equal(byCurrency.length, totals.length);
  for (const line of totals) {
    const values = line.split('|');
    const row = byCurrency.find((x) => x[2] === values[0]);
    assert.deepEqual(row.slice(0, 9), [day, day, ...values.slice(0, 7)]);
    assert.deepEqual(row.slice(9).map(ledgerMicros), values.slice(7).map(ledgerMicros));
  }
  console.log(
    'PASS exact CSV reconciliation',
    financeRows.length,
    'active accounts',
    orderRows.length,
    'order groups',
    byCurrency.length,
    'currencies',
  );
  await loadPeriodFinanceReport(staff, '2024-01-01', '2024-12-31');
  await assert.rejects(loadPeriodFinanceReport(staff, '2023-12-31', '2024-12-31'), /400 22023/);
  await loadOrderOperationsReport(staff, '2024-01-01', '2024-03-30');
  await assert.rejects(loadOrderOperationsReport(staff, '2024-01-01', '2024-03-31'), /400 22023/);
  console.log('PASS inclusive 366/367-day finance and 90/91-day order caps');
  // Move only the synthetic order's creation time after all ledger and stock checks.
  const count = async (date) =>
    (await loadOrderOperationsReport(staff, date, date)).rows.reduce((n, r) => n + BigInt(r.order_count), 0n);
  const feb = '2024-02-29',
    mar = '2024-03-01';
  const a = await count(feb),
    b = await count(mar);
  for (const [instant, left, right] of [
    ['20:59:59.999999', 1n, 0n],
    ['21:00:00', 0n, 1n],
  ]) {
    sql(
      "update public.customer_orders set created_at=timestamptz '2024-02-29 " +
        instant +
        "+00' where id='" +
        order +
        "'",
    );
    assert.equal(await count(feb), a + left);
    assert.equal(await count(mar), b + right);
  }
  console.log('PASS Aden midnight at leap-day rollover counted exactly once on either side');
};
