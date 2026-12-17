const { adapter, readClient } = require('./local-postgrest.cjs');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const sql = (query) =>
  execFileSync('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1', '-c', query], { encoding: 'utf8' }).trim();
(async () => {
  const api = await import('../packages/api/index.ts');
  const courier = adapter('12e30000-0000-4000-8000-000000000020'),
    staff = adapter('34050000-0000-4000-8000-000000000090'),
    buyer = adapter('38000000-0000-4000-8000-000000000010');
  const order = process.env.QA_ORDER;
  assert.match(order, /^[a-f0-9-]{36}$/);
  const posted = () =>
    sql(
      "select count(*) from overback_private.courier_settlement_postings p join overback_private.ledger_journals j on p.journal_id=j.id where p.order_id='" +
        order +
        "' and j.source_type='courier_settlement'",
    );
  const delivered = () =>
    sql(
      "select count(*) from overback_private.ledger_journals where source_type='order_delivery' and source_id='" +
        order +
        "'",
    );
  assert.equal(delivered(), '0');
  assert.equal(posted(), '0');
  const tasks = async (view) =>
    (await api.loadCourierWorkspaceQueue(courier, view, 0)).rows.find((r) => r.order_id === order);
  const collection = async (settled) =>
    (await api.loadCollectionQueue(staff, settled, 0)).rows.find((r) => r.order_id === order);
  const t = await tasks('tasks');
  assert.equal(t.status, 'out_for_delivery');
  assert.equal(Number(t.due_at_delivery), 304);
  console.log('PASS courier task SAR 304');
  if (process.env.QA_DELIVERY_CASE === 'delivery-failed') {
    const inventory = () =>
      sql(
        "select quantity,stock_value_yer from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030'",
      );
    const before = inventory();
    const failure = (amount) =>
      api.recordDelivery(courier, {
        order_id: order,
        amount,
        outcome: 'delivery_failed',
        note: 'QA no answer',
      });
    const restock = (who, reason = 'QA returned') =>
      api.changeDispatch(who, { action: 'return', order_id: order, reason });
    await assert.rejects(restock(staff), /400 22023/);
    await assert.rejects(failure('1'), /400 22023/);
    assert.equal(await failure('0'), 'delivery_failed');
    assert.equal(await failure('0'), 'delivery_failed');
    assert.equal(inventory(), before);
    await assert.rejects(restock(courier), /403 42501/);
    assert.equal(await restock(staff), 'returned_to_warehouse');
    const after = inventory();
    assert.equal(Number(after.split('|')[0]) - Number(before.split('|')[0]), 3);
    const { ledgerMicros } = await import('../packages/validation/index.ts');
    const cost = sql(
      "select sum(cost_yer) from overback_private.order_stock_issue_lines where order_id='" + order + "'",
    );
    assert.equal(ledgerMicros(after.split('|')[1]) - ledgerMicros(before.split('|')[1]), ledgerMicros(cost));
    assert.equal(await restock(staff), 'returned_to_warehouse');
    await assert.rejects(restock(staff, 'different reason'), /400 22023/);
    assert.equal(inventory(), after);
    assert.equal(delivered(), '0');
    assert.equal(posted(), '0');
    assert.equal(
      sql("select count(*) from overback_private.courier_collections where order_id='" + order + "'"),
      '0',
    );
    assert.equal(await tasks('cash'), undefined);
    console.log(
      'PASS failed delivery: no collection or revenue, 3 units and original cost restored once after warehouse receipt',
    );
    return;
  }
  const deliver = (who, amount) =>
    api.recordDelivery(who, { order_id: order, amount, outcome: 'delivered', note: 'QA delivery' });
  await assert.rejects(deliver(buyer, '304'), /403 42501/);
  await assert.rejects(deliver(courier, '303'), /400 22023/);
  assert.equal(delivered(), '0');
  assert.equal(await deliver(courier, '304'), 'delivered');
  assert.equal(await deliver(courier, '304'), 'delivered');
  assert.equal(await tasks('tasks'), undefined);
  const cash = await tasks('cash');
  assert.equal(Number(cash.collected_amount), 304);
  assert.equal(delivered(), '1');
  assert.equal(posted(), '0');
  console.log('PASS delivery retry and pending cash, one delivery journal, invalid delivery denied');
  sql(
    "update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090'",
  );
  const col = await collection(false);
  assert.equal(Number(col.amount), 304);
  const drawer = sql('select drawer from qa_target');
  const opts = await api.loadSettlementCashOptions(staff);
  assert.ok(opts.accounts.some((a) => a.id === drawer));
  const settle = (who, amount) =>
    api.settleAccountedCollection(who, {
      order_id: order,
      amount,
      note: 'QA settled',
      subaccount_id: drawer,
    });
  await assert.rejects(settle(courier, '304'), /403 42501/);
  await assert.rejects(settle(staff, '305'), /400 22023/);
  assert.equal(posted(), '0');
  assert.equal(await settle(staff, '304'), 'settled');
  assert.equal(await settle(staff, '304'), 'settled');
  assert.equal(await collection(false), undefined);
  assert.equal(Number((await collection(true)).received_amount), 304);
  assert.equal(await tasks('cash'), undefined);
  assert.equal(posted(), '1');
  assert.equal(delivered(), '1');
  console.log(
    'PASS collection settlement retry and queues, one settlement journal, invalid settlement denied',
  );
  const { loadStaffOrders, confirmationTask } = await import(
    '../apps/dashboard/src/lib/order-confirmation.ts'
  );
  sql(
    "update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090'",
  );
  const reader = readClient('34050000-0000-4000-8000-000000000090');
  const legacy = process.env.QA_DELIVERY_CASE === 'delivery-baseline';
  const task = await confirmationTask(reader);
  assert.equal(task.status, legacy ? 'pending_confirmation' : 'confirmable');
  const list = await loadStaffOrders(reader, { page: 0, confirmable: true });
  assert.equal(list.pendingOnly, legacy);
  const count = Number(
    sql(
      "select count(*) from public.customer_orders o where status='pending_confirmation' " +
        (legacy
          ? ''
          : "and (payment_method='cash_on_delivery' or exists(select 1 from public.order_transfers t where t.order_id=o.id and t.status='verified'))"),
    ),
  );
  assert.equal(task.count, count);
  assert.equal(list.data.rows.length, Math.min(count, 20));
  assert.ok(list.data.rows.every((r) => r.status === 'pending_confirmation'));
  console.log(
    'PASS Supabase client and PostgREST queue/count agree for',
    legacy ? 'baseline' : 'candidate',
    count,
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
