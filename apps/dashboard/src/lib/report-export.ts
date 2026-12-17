// Shared local-date range for the report UI and private download route.
export const adenReportDate = (days = 0, now = Date.now()) =>
  new Date(now + 3 * 3600000 + days * 86400000).toISOString().slice(0, 10);
export function validReportRange(
  from: unknown,
  to: unknown,
  today = adenReportDate(),
  kind: 'orders' | 'finance' = 'orders',
): boolean {
  if (
    typeof from !== 'string' ||
    typeof to !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(from) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(to)
  )
    return false;
  const start = Date.parse(from + 'T00:00:00Z'),
    end = Date.parse(to + 'T00:00:00Z');
  return (
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    new Date(start).toISOString().slice(0, 10) === from &&
    new Date(end).toISOString().slice(0, 10) === to &&
    from >= '2000-01-01' &&
    to <= today &&
    end >= start &&
    end - start <= (kind === 'finance' ? 365 : 89) * 86400000
  );
}
type Cell = { text: string } | { decimal: string };
export const textCell = (text: string): Cell => ({ text });
export const numberCell = (decimal: string): Cell => ({ decimal });
function encode(cell: Cell): string {
  if ('decimal' in cell) {
    if (!/^-?\d+(?:\.\d+)?$/.test(cell.decimal)) throw Error('invalid report decimal');
    return cell.decimal;
  }
  // Quoting alone does not prevent formula execution in spreadsheet software.
  const s = /^[\s\u0000-\u001f\u007f]*[=+@-]|^[\t\r\n]/.test(cell.text) ? "'" + cell.text : cell.text;
  return '"' + s.replaceAll('"', '""') + '"';
}
export function reportCsv(headers: string[], rows: Cell[][]): string {
  if (rows.some((r) => r.length !== headers.length)) throw Error('report column mismatch');
  return (
    '\uFEFF' + [headers.map(textCell), ...rows].map((row) => row.map(encode).join(',')).join('\r\n') + '\r\n'
  );
}

export function inventoryExportParams(p: URLSearchParams) {
  const kind = p.get('kind'),
    raw = p.get('page'),
    mode = p.get('mode');
  if (!raw || !/^\d{1,5}$/.test(raw) || Number(raw) > 10000) return null;
  const page = Number(raw);
  if (
    kind === 'alerts' &&
    (mode === 'low' || mode === 'expiry' || mode === 'expired' || mode === 'settings')
  ) {
    const days = p.get('days');
    if (days !== '7' && days !== '30' && days !== '60' && days !== '90') return null;
    return { kind, mode, page, days: Number(days) } as const;
  }
  if (kind === 'reconciliation' && (mode === 'all' || mode === 'differences'))
    return { kind, mode, page, onlyDifferences: mode === 'differences' } as const;
  return null;
}

export function reportPresets(now = Date.now()) {
  const today = adenReportDate(0, now),
    monthStart = today.slice(0, 7) + '-01';
  const previousEnd = new Date(Date.parse(monthStart + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
  return [
    { key: 'today', label: 'اليوم', from: today, to: today },
    { key: 'week', label: 'آخر 7 أيام', from: adenReportDate(-6, now), to: today },
    { key: '30days', label: 'آخر 30 يوماً', from: adenReportDate(-29, now), to: today },
    { key: 'month', label: 'هذا الشهر', from: monthStart, to: today },
    { key: 'previous', label: 'الشهر السابق', from: previousEnd.slice(0, 7) + '-01', to: previousEnd },
  ];
}
