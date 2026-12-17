import test from 'node:test';
import assert from 'node:assert/strict';
import { salesConfirmation, transferDecision } from '../apps/dashboard/src/lib/order-confirmation.ts';
import { loadOrders } from '../packages/api/index.ts';

test('reviewer needs a verified transfer, including when another signal disagrees', () => {
  for (const state of ['submitted', 'rejected', 'awaiting_proof']) {
    assert.equal(transferDecision(state, true).allowed, false);
  }
  assert.equal(transferDecision('verified', null).allowed, true);
});

test('sales receives a single decision and fails closed on unreadable results', async () => {
  for (const [data, error, expected] of [
    [{ overback_can_confirm: true }, null, true],
    [{ overback_can_confirm: false }, null, false],
    [{ overback_can_confirm: 'true' }, null, null],
    [null, null, null],
    [{ overback_can_confirm: true }, { message: 'unavailable' }, null],
  ]) {
    const client = {
      from(table) {
        assert.equal(table, 'customer_orders');
        return this;
      },
      select(fields) {
        assert.equal(fields, 'overback_can_confirm');
        return this;
      },
      eq(key, value) {
        assert.deepEqual([key, value], ['id', 'order']);
        return this;
      },
      single() {
        return { data, error };
      },
    };
    const eligible = await salesConfirmation(client, 'order');
    assert.equal(eligible, expected);
    const decision = transferDecision(undefined, eligible);
    assert.equal(decision.allowed, expected === true);
    if (expected === null) assert.match(decision.message, /تعذر/);
  }
});

test('ready queue filters in the database before pagination and keeps all pending separate', async () => {
  for (const confirmable of [true, false]) {
    const filters = [];
    const client = {
      from() {
        return this;
      },
      select() {
        return this;
      },
      order() {
        return this;
      },
      range(from, to) {
        assert.deepEqual([from, to], [20, 40]);
        return this;
      },
      eq(k, v) {
        filters.push([k, v]);
        return this;
      },
      data: [],
    };
    await loadOrders(client, {
      page: 1,
      confirmable,
      status: confirmable ? undefined : 'pending_confirmation',
    });
    assert.deepEqual(filters, [
      ['status', 'pending_confirmation'],
      ...(confirmable ? [['overback_can_confirm', true]] : []),
    ]);
  }
});

import { loadStaffOrders, confirmationTask } from '../apps/dashboard/src/lib/order-confirmation.ts';
test('legacy queue keeps pagination, staff search and pending status without inferring a payment decision', async () => {
  const queries = [];
  const client = {
    from() {
      const filters = [];
      queries.push(filters);
      return {
        select() {
          return this;
        },
        order() {
          return this;
        },
        range(a, b) {
          filters.push([a, b]);
          return this;
        },
        eq(k, v) {
          filters.push([k, v]);
          return this;
        },
        ilike(k, v) {
          filters.push([k, v]);
          return this;
        },
        data: [],
        error: queries.length === 1 ? { code: '42703' } : null,
      };
    },
  };
  const r = await loadStaffOrders(client, { page: 2, confirmable: true, staffSearch: '777111222' });
  assert.equal(r.pendingOnly, true);
  assert.equal(queries.length, 2);
  assert.deepEqual(
    queries[1],
    queries[0].filter(([key]) => key !== 'overback_can_confirm'),
  );
  assert.deepEqual(queries[1][0], [40, 60]);
  assert.ok(queries[1].some(([k, v]) => k === 'status' && v === 'pending_confirmation'));
  assert.ok(queries[1].some(([key]) => key === 'address_snapshot->>phone'));
});
test('authorization and network errors do not switch the order list to another scope', async () => {
  for (const code of ['42501', 'PGRST301', '57014']) {
    let calls = 0;
    const client = {
      from() {
        calls++;
        return this;
      },
      select() {
        return this;
      },
      order() {
        return this;
      },
      range() {
        return this;
      },
      eq() {
        return this;
      },
      error: { code },
    };
    await assert.rejects(loadStaffOrders(client, { page: 0, confirmable: true }), (e) => e.code === code);
    assert.equal(calls, 1);
  }
});
test('the overview distinguishes pending orders from confirmed eligibility and accepts a zero count', async () => {
  for (const ready of [0, 3, null]) {
    const client = {
      from() {
        return this;
      },
      select() {
        return this;
      },
      eq(k) {
        return k === 'status' ? this : { count: ready, error: ready === null ? {} : null };
      },
      count: 9,
    };
    const result = await confirmationTask(client);
    assert.deepEqual(result, {
      status: ready === null ? 'pending_confirmation' : 'confirmable',
      count: ready ?? 9,
    });
  }
});
