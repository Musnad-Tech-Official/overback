import type {SupabaseClient} from '@supabase/supabase-js';
import {loadOrderOperationsReport} from '@overback/api';
import {storeOverviewSchema} from '@overback/validation';
import {orderAmountCents, summarizeOrderOperations} from './order-operations-summary.ts';

const numbers = new Intl.NumberFormat('ar-YE');
export function formatDecimal(value: string) {
  const [whole, fraction] = value.split('.');
  const decimals = fraction && /[1-9]/.test(fraction)
    ? '٫' + fraction.replace(/\d/g, digit => '٠١٢٣٤٥٦٧٨٩'[Number(digit)]!)
    : '';
  return numbers.format(BigInt(whole!)) + decimals;
}

export function parseOverview(input: unknown, from: string, to: string) {
  const {report, trend} = storeOverviewSchema.parse(input);
  if (report.from !== from || report.to !== to) throw Error('Unexpected summary range');
  const end = Date.parse(to + 'T00:00:00Z');
  const days = Array.from({length: 7}, (_, i) =>
    new Date(end - (6 - i) * 86400000).toISOString().slice(0, 10)
  );
  const series = new Map<string, Map<string, string>>();
  for (const {day, currency_code: currency, delivered_gross: gross} of trend) {
    const amounts = series.get(currency) ?? new Map<string, string>();
    if (!days.includes(day) || amounts.has(day)) throw Error('Unexpected day in sales trend');
    amounts.set(day, gross);
    series.set(currency, amounts);
  }
  const charts = Array.from(series, ([currency, amounts]) => {
    const values = days.map(day => amounts.get(day) ?? '0');
    const totals = values.map(orderAmountCents);
    const peak = totals.reduce((best, n, i) => n > totals[best]! ? i : best, 0);
    const max = totals[peak]!;
    const points = days.map((day, i) => ({
      day, value: values[i]!, x: 16 + i * 48,
      // Convert only the bounded drawing coordinate, never a monetary total.
      y: max === BigInt(0) ? 92 : 92 - Number(totals[i]! * BigInt(7200) / max) / 100
    }));
    return {currency, maximum: values[peak]!, points};
  });
  return {summary: summarizeOrderOperations(report.rows), charts};
}

export async function loadStoreOverview(client: SupabaseClient, from: string, to: string) {
  const {data, error} = await client.rpc('overback_store_overview', {p_from: from, p_to: to});
  if (error?.code === 'PGRST202') {
    // During a rolling upgrade an older database still supports the period summary.
    const report = await loadOrderOperationsReport(client, from, to);
    return {summary: summarizeOrderOperations(report.rows), charts: null};
  }
  if (error) throw error;
  return parseOverview(data, from, to);
}

export type StoreOverviewData = Awaited<ReturnType<typeof loadStoreOverview>>;
