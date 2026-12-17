// A corrected proof commits while a reviewer is trying to reject the old one.
// All users, storage metadata and orders live only in the disposable cluster.
const { adapter, readClient } = require('./local-postgrest.cjs');
const assert = require('node:assert/strict');
const { execFileSync, spawn } = require('node:child_process');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const sql = (q) =>
  execFileSync('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();

(async () => {
  const { loadTransferQueue } = await import('../packages/api/index.ts');
  const { loadReviewProofs, reviewSnapshot } = await import('../apps/dashboard/src/lib/receipt-review.ts');
  const reviewer = '34050000-0000-4000-8000-000000000090',
    customer = '38000000-0000-4000-8000-000000000010';
  const staff = adapter(reviewer),
    buyer = adapter(customer),
    other = adapter('13b00000-0000-4000-8000-000000000020');
  const order = process.env.QA_ORDER;
  assert.match(order, /^[0-9a-f-]{36}$/);
  const read = async () => {
    const { rows } = await loadTransferQueue(readClient(reviewer), 0, 'submitted', order);
    assert.equal(rows.length, 1);
    const proofs = await loadReviewProofs(staff, rows);
    return { proof: reviewSnapshot(rows[0], proofs[order]), row: rows[0] };
  };
  const original = await read();
  assert.equal(original.proof.state, 'original');
  const reject = (client, path, state) =>
    client.rpc('overback_reject_reviewed_transfer', {
      p_order: order,
      p_path: path,
      p_state: state,
      p_note: 'QA no funds received',
    });
  await assert.rejects(buyer.rpc('overback_review_proofs', { p_orders: [order] }), /403 42501/);
  await assert.rejects(staff.rpc('overback_review_proofs', { p_orders: Array(31).fill(order) }), /400 22023/);
  await assert.rejects(reject(other, original.row.receipt_path, 'original'), /403 42501/);
  assert.equal(
    (
      await staff.rpc('overback_request_transfer_correction', {
        p_order: order,
        p_note: 'QA unreadable proof',
      })
    ).data,
    true,
  );
  await assert.rejects(reject(staff, original.row.receipt_path, 'original'), /400 22023/);
  const pending = await read();
  assert.equal(pending.proof.state, 'pending');
  const operation = randomUUID();
  const reserve = (client) =>
    client.rpc('overback_reserve_corrected_receipt', { p_order: order, p_operation: operation });
  await assert.rejects(reserve(other), /403 42501/);
  const path = (await reserve(buyer)).data;
  assert.equal(path, order + '/receipt-v1');
  assert.equal((await reserve(buyer)).data, path);
  console.log('PASS staff-only correction queue, page limit, changed state and customer reservation replay');
  const lock = spawn('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1'], { stdio: ['pipe', 'pipe', 'inherit'] });
  try {
    lock.stdin.write(`begin;
   set local request.jwt.claims='{"sub":"${customer}","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}';
   set local role authenticated;
   insert into storage.objects(bucket_id,name) values('payment-receipts','${path}');
   select public.overback_submit_corrected_receipt('${order}','QA-REVISED','${path}');\n`);
    const [row] = await once(lock.stdout, 'data', { signal: AbortSignal.timeout(10000) });
    assert.equal(String(row).trim(), 't');
    const stale = Promise.allSettled([reject(staff, pending.row.receipt_path, 'pending')]);
    let waiting = false;
    for (let i = 0; i < 65 && !waiting; i++) {
      waiting =
        sql(
          "select exists(select from pg_stat_activity where wait_event_type='Lock' and query like '%overback_reject_reviewed_transfer%')",
        ) === 't';
      if (!waiting) await new Promise((resolve) => setTimeout(resolve, 50));
    }
    lock.stdin.end('commit;\n');
    const [response] = await stale;
    assert.ok(waiting, 'rejection must wait on the customer submission');
    assert.equal(response.status, 'rejected');
    assert.match(response.reason.message, /400 22023/);
  } finally {
    if (!lock.stdin.writableEnded) lock.stdin.end('rollback;\n');
  }
  const updated = await read();
  assert.equal(updated.proof.state, 'corrected');
  assert.equal(updated.row.receipt_path, path);
  assert.equal(updated.row.customer_reference, 'QA-REVISED');
  assert.equal(
    sql(
      `select o.status='pending_confirmation' and h.released_at is null from public.customer_orders o join overback_private.checkout_holds h on h.id=o.hold_id where o.id='${order}'`,
    ),
    't',
  );
  console.log(
    'PASS stale rejection waited for concurrent submission, corrected reference kept, order pending and stock hold intact',
  );
  const valid = () => reject(staff, path, 'corrected');
  assert.equal((await valid()).data, 'rejected');
  assert.equal((await valid()).data, 'rejected');
  assert.equal(
    sql(
      `select o.status='cancelled' and h.released_at is not null from public.customer_orders o join overback_private.checkout_holds h on h.id=o.hold_id where o.id='${order}'`,
    ),
    't',
  );
  assert.equal(
    sql(
      `select count(*) from overback_private.order_events where order_id='${order}' and reason='transfer_rejected_no_funds'`,
    ),
    '1',
  );
  assert.equal(sql(`select count(*) from overback_private.ledger_journals where source_id='${order}'`), '0');
  console.log('PASS reviewed rejection retried, one cancellation, hold released, no ledger journal');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
