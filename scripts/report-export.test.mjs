import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adenReportDate,
  validReportRange,
  reportCsv,
  textCell,
  numberCell,
  inventoryExportParams,
} from '../apps/dashboard/src/lib/report-export.ts';
test('Aden date boundary and strict calendar range', () => {
  assert.equal(adenReportDate(0, Date.parse('2026-12-08T21:01:00Z')), '2026-12-09');
  assert.equal(validReportRange('2026-09-10', '2026-12-08', '2026-12-08'), true);
  assert.equal(validReportRange('2026-09-09', '2026-12-08', '2026-12-08'), false);
  for (const [a, b] of [
    ['2026-02-30', '2026-03-03'],
    ['2026-12-09', '2026-12-09'],
    ['2026-12-08', '2026-12-07'],
    ['1999-12-31', '2000-01-01'],
    ['2026-1-01', '2026-01-01'],
  ])
    assert.equal(validReportRange(a, b, '2026-12-08'), false);
  assert.equal(validReportRange('2024-02-29', '2024-02-29', '2026-12-08'), true);
});
test('Arabic UTF-8 BOM, quote escaping, formula neutralization and exact decimals', () => {
  const csv = reportCsv(
    ['اسم الحساب', 'القيمة'],
    [
      [textCell('حساب "تجريبي", أول'), numberCell('9999999999999.123456')],
      [textCell(' =SUM(A1:A2)'), numberCell('-1000.000001')],
      [textCell('\t@x'), numberCell('0')],
    ],
  );
  assert.equal(
    csv,
    '\uFEFF"اسم الحساب","القيمة"\r\n"حساب ""تجريبي"", أول",9999999999999.123456\r\n"\' =SUM(A1:A2)",-1000.000001\r\n"\'\t@x",0\r\n',
  );
  for (const v of ['=1+1', '1,000', '1e3', 'NaN', 'Infinity', '+123'])
    assert.throws(() => reportCsv(['x'], [[numberCell(v)]]));
  assert.throws(() => reportCsv(['x'], [[textCell('a'), textCell('b')]]));
  assert.equal(reportCsv(['x'], []), '\uFEFF"x"\r\n');
});

test('inventory exports accept only explicit bounded pages and known modes', () => {
  const parse = (s) => inventoryExportParams(new URLSearchParams(s));
  assert.deepEqual(parse('kind=alerts&mode=expiry&days=60&page=2'), {
    kind: 'alerts',
    mode: 'expiry',
    days: 60,
    page: 2,
  });
  assert.deepEqual(parse('kind=reconciliation&mode=differences&page=0'), {
    kind: 'reconciliation',
    mode: 'differences',
    page: 0,
    onlyDifferences: true,
  });
  assert.deepEqual(parse('kind=reconciliation&mode=all&page=10000'), {
    kind: 'reconciliation',
    mode: 'all',
    page: 10000,
    onlyDifferences: false,
  });
  for (const s of [
    'kind=alerts&mode=expiry&days=14&page=0',
    'kind=alerts&mode=unknown&days=30&page=0',
    'kind=reconciliation&mode=all&page=-1',
    'kind=reconciliation&mode=all&page=10001',
    'kind=reconciliation&mode=all',
    'kind=reconciliation&mode=all&page=1.5',
    'kind=other&mode=all&page=0',
  ])
    assert.equal(parse(s), null);
});

import { reportPresets } from '../apps/dashboard/src/lib/report-export.ts';
test('report presets obey Aden midnight, leap years and inclusive ranges', () => {
  const p = reportPresets(Date.parse('2024-02-29T21:00:00Z'));
  assert.deepEqual(
    p.find((x) => x.key === 'previous'),
    { key: 'previous', label: 'الشهر السابق', from: '2024-02-01', to: '2024-02-29' },
  );
  assert.equal(p.find((x) => x.key === 'today').from, '2024-03-01');
  assert.equal(p.find((x) => x.key === 'week').from, '2024-02-24');
  assert.ok(p.every((x) => validReportRange(x.from, x.to, '2024-03-01')));
  const jan = reportPresets(Date.parse('2026-01-01T00:00:00Z'));
  assert.equal(jan.find((x) => x.key === 'previous').from, '2025-12-01');
});

import { summarizeOrderOperations } from '../apps/dashboard/src/lib/order-operations-summary.ts';
test('order summary keeps currencies separate and exact decimals, separates cancellation from delivery', () => {
  const rows = [
    {
      currency_code: 'YER',
      status: 'delivered',
      payment_method: 'cash_on_delivery',
      order_count: '2',
      gross_order_value: '9007199254740993.01',
    },
    {
      currency_code: 'YER',
      status: 'cancelled',
      payment_method: 'manual_transfer',
      order_count: '1',
      gross_order_value: '0.99',
    },
    {
      currency_code: 'SAR',
      status: 'preparing',
      payment_method: 'manual_transfer',
      order_count: '3',
      gross_order_value: '5.2',
    },
  ];
  assert.deepEqual(summarizeOrderOperations(rows), [
    {
      currency: 'YER',
      total: '3',
      delivered: '2',
      cancelled: '1',
      other: '0',
      cod: '2',
      transfer: '1',
      gross: '9007199254740994.00',
      deliveredGross: '9007199254740993.01',
      cancelledGross: '0.99',
    },
    {
      currency: 'SAR',
      total: '3',
      delivered: '0',
      cancelled: '0',
      other: '3',
      cod: '0',
      transfer: '3',
      gross: '5.20',
      deliveredGross: '0.00',
      cancelledGross: '0.00',
    },
  ]);
  assert.throws(() => summarizeOrderOperations([rows[0], rows[0]]));
  assert.deepEqual(summarizeOrderOperations([]), []);
});

import { orderOperationsReportSchema } from '../packages/validation/index.ts';
import { financeFile, orderFile } from '../apps/dashboard/src/lib/report-files.ts';
test('financial exports cover a full leap year while operations stay within ninety days', () => {
  const today = '2026-12-07';
  assert.ok(validReportRange('2024-01-01', '2024-12-31', today, 'finance'));
  assert.ok(!validReportRange('2024-01-01', '2024-12-31', today));
  assert.ok(!validReportRange('2023-12-31', '2024-12-31', today, 'finance'));
  assert.ok(!validReportRange('2026-12-07', '2026-12-08', today, 'finance'));
  assert.equal(adenReportDate(0, Date.parse('2024-02-29T20:59:59.999Z')), '2024-02-29');
  assert.equal(adenReportDate(0, Date.parse('2024-02-29T21:00:00.000Z')), '2024-03-01');
});
test('order export and summary share a validated unique cohort', () => {
  const line = {
    currency_code: 'SAR',
    status: 'delivered',
    payment_method: 'cash_on_delivery',
    order_count: '1',
    gross_order_value: '17.04',
  };
  const data = {
    from: '2024-02-29',
    to: '2024-02-29',
    rows: [line, { ...line, payment_method: 'manual_transfer' }],
  };
  const parsed = orderOperationsReportSchema.parse(data);
  assert.match(orderFile('order-summary', parsed), /"SAR",2,2,0,0,1,1,34.08,34.08,0.00/);
  assert.equal(orderFile('orders', parsed).trim().split('\r\n').length, 3);
  assert.throws(
    () => orderOperationsReportSchema.parse({ ...data, rows: [line, line] }),
    /duplicate report group/,
  );
});
test('finance export preserves offsetting activity, exact balances and refuses an unbalanced report', () => {
  const first = {
    code: '1000',
    name_ar: 'نقد',
    class: 'asset',
    debit_yer: '1.123456',
    credit_yer: '1.123456',
    balance_yer: '0',
  };
  const r = {
    from: '2024-02-29',
    to: '2024-02-29',
    currency: 'YER',
    journal_count: '1',
    balanced: true,
    accounts: [first, { ...first, code: '1001', debit_yer: '0', credit_yer: '0' }],
  };
  const csv = financeFile(r);
  assert.match(csv, /,1\.123456,1\.123456,0\r\n$/);
  assert.doesNotMatch(csv, /"1001"/);
  assert.throws(() => financeFile({ ...r, balanced: false }), /Unbalanced/);
});

import { periodResult } from '../apps/dashboard/src/lib/period-result.ts';
import { orderReturnPath } from '../apps/dashboard/src/lib/order-return.ts';

test('Period result keeps six decimals, separates delivery, excludes assets and respects reversals', () => {
  const values = periodResult([
    {code:'4100',class:'revenue',balance_yer:'-1000.000001'},
    {code:'4110',class:'revenue',balance_yer:'-50'},
    {code:'5100',class:'expense',balance_yer:'1100'},
    {code:'5200',class:'expense',balance_yer:'-10.000001'},
    {code:'1200',class:'asset',balance_yer:'999999999999.999999'},
  ]);
  assert.deepEqual(values,{revenue:1050000001n,delivery:50000000n,cost:1100000000n,otherExpenses:-10000001n,net:-39999998n});
  assert.equal(periodResult([]).net,0n);
});

test('Order mutations retain validated filters only', () => {
  const form = new FormData();
  form.set('list_q','  اسم &result=other ');
  form.set('list_page','2');
  form.set('list_status','confirmable');
  const url = new URL(orderReturnPath(form,'id','saved'),'https://qa.invalid');
  assert.equal(url.pathname,'/orders');
  assert.equal(url.searchParams.get('q'),'اسم &result=other');
  assert.deepEqual(url.searchParams.getAll('result'),['saved']);
  assert.equal(url.searchParams.get('status'),'confirmable');
  assert.equal(url.searchParams.get('page'),'2');
  form.delete('list_q');
  form.set('list_status','unknown');
  form.set('list_page','10001');
  assert.equal(orderReturnPath(form,'id','saved'),'/orders?order=id&result=saved');
});
