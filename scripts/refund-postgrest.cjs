const crypto = require('crypto'),
  http = require('http'),
  assert = require('assert/strict');
// Only invoked by verify-refund-postgrest.sh with a private synthetic fixture.
const host = process.env.PGHOST;
if (
  !/^\/tmp\/ob-refund\.[A-Za-z0-9]+$/.test(host) ||
  process.env.PGRST_SERVER_UNIX_SOCKET !== host + '/api.sock' ||
  process.env.PGDATABASE !== 'postgres'
)
  throw Error('local disposable sockets required');
const encode = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
function adapter(actor) {
  const prefix =
    encode({ alg: 'HS256', typ: 'JWT' }) +
    '.' +
    encode({
      sub: actor,
      session_id: actor.slice(0, -1) + '1',
      role: 'authenticated',
      is_anonymous: false,
      exp: Math.floor(Date.now() / 1000) + 60,
    });
  const token =
    prefix +
    '.' +
    crypto.createHmac('sha256', process.env.PGRST_JWT_SECRET).update(prefix).digest('base64url');
  return {
    rpc(name, body) {
      const res = new Promise((resolve, reject) => {
        http
          .request(
            {
              signal: AbortSignal.timeout(15000),
              socketPath: process.env.PGRST_SERVER_UNIX_SOCKET,
              path: '/rpc/' + name,
              method: 'POST',
              headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
            },
            (r) => {
              let s = '';
              r.on('data', (x) => (s += x));
              r.on('end', () => {
                if (r.statusCode !== 200) return reject(Error(r.statusCode + ' ' + JSON.parse(s).code));
                resolve({ data: JSON.parse(s), error: null });
              });
            },
          )
          .on('error', reject)
          .end(JSON.stringify(body));
      });
      res.abortSignal = () => res;
      return res;
    },
  };
}

(async () => {
  const { loadFailedPrepaidRefunds, recordFailedPrepaidRefund, cancelVerifiedPrepaid, loadMyFailedRefunds } =
    await import('../packages/api/index.ts');
  const staff = adapter('34050000-0000-4000-8000-000000000090');
  const buyer = adapter('38000000-0000-4000-8000-000000000010');
  const other = adapter('13b00000-0000-4000-8000-000000000020');
  const manager = adapter('11b40000-0000-4000-8000-000000000090');
  const order = process.env.QA_ORDER;
  assert.match(order, /^[0-9a-f-]{36}$/);
  const account = '12e40000-0000-4000-8000-000000000010';
  const status = (client) => loadMyFailedRefunds(client, [order]);
  console.log(
    'QA amount representation',
    (await staff.rpc('overback_failed_prepaid_queue', { p_page: 0 })).data.map((r) => r.amount),
  );
  const queue = async () =>
    (await loadFailedPrepaidRefunds(staff, 0)).rows.find((row) => row.order_id === order);
  assert.equal(await queue(), undefined);
  await assert.rejects(loadFailedPrepaidRefunds(buyer, 0), /403 42501/);
  await assert.rejects(cancelVerifiedPrepaid(buyer, order, 'QA wrong role'), /403 42501/);
  assert.deepEqual(await status(buyer), []);
  console.log('PASS customer cannot cancel a verified transfer or read the staff queue');
  assert.equal(await cancelVerifiedPrepaid(staff, order, 'QA agreed cancellation'), 'cancelled');
  const pending = await queue();
  assert.equal(pending.status, 'pending');
  assert.equal(pending.account_id, account);
  assert.equal(pending.currency_code, 'SAR');
  assert.match(pending.amount, /^104(\.0+)?$/);
  assert.equal((await status(buyer))[0].status, 'pending');
  assert.deepEqual(await status(other), []);
  console.log('PASS independent pending refund of SAR 104 visible only to entitled accounts');
  const pay = (client, reference = 'QA-JOINT-REFUND') =>
    recordFailedPrepaidRefund(client, order, account, reference, 'QA confirmed');
  await assert.rejects(pay(buyer), /403 42501/);
  const { execFileSync, spawn } = require('child_process');
  const sql = (q) =>
    execFileSync('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
  const lock = spawn('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1'], { stdio: ['pipe', 'pipe', 'inherit'] });
  try {
    lock.stdin.write("begin;select id from public.customer_orders where id='" + order + "' for update;\n");
    const [row] = await require('events').once(lock.stdout, 'data', { signal: AbortSignal.timeout(5000) });
    assert.equal(String(row).trim(), order);
    const both = Promise.allSettled([pay(staff), pay(manager)]);
    let count = 0;
    for (let i = 0; i < 50; i++) {
      count = Number(
        sql(
          "select count(*) from pg_stat_activity where wait_event_type='Lock' and query like '%overback_refund_failed_prepaid%'",
        ),
      );
      if (count === 2) break;
      await new Promise((r) => setTimeout(r, 40));
    }
    lock.stdin.end('rollback;\n');
    const responses = await both;
    assert.equal(count, 2);
    assert.deepEqual(responses, [
      { status: 'fulfilled', value: 'refunded' },
      { status: 'fulfilled', value: 'refunded' },
    ]);
    console.log(
      'PASS observed both concurrent HTTP calls waiting on the same order and both acknowledged the same payout',
    );
  } finally {
    if (!lock.stdin.writableEnded) lock.stdin.end('rollback;\n');
  }
  assert.equal((await queue()).reference, 'QA-JOINT-REFUND');
  await assert.rejects(pay(manager, 'QA-OTHER-REF'), /400 22023/);
  assert.equal((await status(buyer))[0].status, 'refunded');
  assert.deepEqual(await status(other), []);
  assert.equal(
    sql(
      "select count(*) from overback_private.ledger_journals where source_id='" +
        order +
        "' and source_type='failed_prepaid_refund'",
    ),
    '1',
  );
  assert.equal(sql("select count(*) from public.inventory_movements where request_id='" + order + "'"), '0');
  assert.equal(
    sql(
      "select sum(l.debit_yer-l.credit_yer)=0 from overback_private.ledger_journals j join overback_private.ledger_lines l on l.journal_id=j.id where j.source_id='" +
        order +
        "' and l.account_code='2200'",
    ),
    't',
  );
  console.log(
    'PASS exactly one payout journal, balanced advance, no stock movement, alternate reference rejected and customer isolation preserved',
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
