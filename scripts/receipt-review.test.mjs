import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewSnapshot, loadReviewProofs } from '../apps/dashboard/src/lib/receipt-review.ts';
import { parseCorrection, correctedPath } from '../apps/mobile/src/lib/transfer-correction.ts';
import { operationId } from '../apps/mobile/src/lib/operation-id.ts';

const order = operationId(),
  path = order + '/receipt';
const transfer = { order_id: order, status: 'submitted', receipt_path: path };
const proof = { state: 'pending', path, note: 'QA replacement', due_at: '2026-12-17T10:00:00+03:00' };
const row = {
  old_path: path,
  latest_path: path,
  completed: false,
  remaining: 3,
  note: proof.note,
  due_at: proof.due_at,
};

test('refuses missing rows, stale data and invalid states before a review', () => {
  for (const raw of [
    undefined,
    {},
    null,
    { ...proof, state: 'awaiting' },
    { ...proof, path: path + '-v1' },
    { ...proof, note: '' },
    { ...proof, due_at: 'invalid' },
    { ...proof, state: 'unknown' },
  ]) {
    assert.equal(reviewSnapshot(transfer, raw), null);
  }
  assert.equal(reviewSnapshot(transfer, proof).state, 'pending');
  assert.equal(reviewSnapshot(transfer, { ...proof, state: 'corrected' }).state, 'corrected');
  assert.equal(
    reviewSnapshot(transfer, { ...proof, state: 'original', note: null, due_at: null }).state,
    'original',
  );
  assert.equal(
    reviewSnapshot(
      { ...transfer, status: 'awaiting_proof', receipt_path: null },
      { path: null, state: 'awaiting' },
    ).state,
    'awaiting',
  );
});
test('one call per active review page, none for a closed page, errors never imply an original image', async () => {
  const rows = Array.from({ length: 30 }, () => ({ ...transfer, order_id: operationId() }));
  const closed = { ...transfer, status: 'verified' };
  const calls = [];
  const client = {
    rpc: async (name, args) => {
      calls.push([name, args]);
      return { data: { [order]: proof }, error: { code: 'PGRST202' } };
    },
  };
  assert.deepEqual(await loadReviewProofs(client, [closed]), {});
  assert.deepEqual(await loadReviewProofs(client, [...rows, closed]), {});
  assert.deepEqual(calls, [['overback_review_proofs', { p_orders: rows.map((t) => t.order_id) }]]);
  assert.deepEqual(
    await loadReviewProofs(
      {
        rpc: async () => {
          throw Error('offline');
        },
      },
      rows,
    ),
    {},
  );
});
test('corrected images must be a later slot belonging to the same order', () => {
  for (const candidate of [
    null,
    path,
    path + '-v0',
    path + '-v4',
    path + '-v1/file1',
    operationId() + '/receipt-v1',
  ]) {
    assert.equal(correctedPath(order, path, candidate), false);
  }
  assert.equal(correctedPath(order, path + '-v2', path + '-v1'), false);
  assert.equal(correctedPath(order, path + '-v2', path + '-v3'), true);
  assert.equal(parseCorrection(order, null), null);
  assert.equal(parseCorrection(order, row).remaining, 3);
  assert.equal(
    parseCorrection(order, { ...row, completed: true, latest_path: path + '-v1' }).completed,
    true,
  );
  for (const patch of [
    { remaining: 4 },
    { remaining: -1 },
    { due_at: '' },
    { completed: true },
    { old_path: 'other' },
    { latest_path: path + '-v2/file2' },
  ]) {
    assert.throws(() => parseCorrection(order, { ...row, ...patch }), /invalid correction/);
  }
});
