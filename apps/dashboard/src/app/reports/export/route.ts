import { serverAuth, hasAuthConfig } from '../../../lib/server-auth';
import { resolveStaffAccess } from '../../../lib/staff-access';
import { adenReportDate, validReportRange } from '../../../lib/report-export';
import { loadOrderOperationsReport, loadPeriodFinanceReport } from '@overback/api';
import { orderFile, financeFile } from '../../../lib/report-files';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
export async function GET(request: Request) {
  if (!hasAuthConfig() || process.env.OVERBACK_REPORTS_ENABLED !== 'true')
    return new Response('Unavailable', { status: 503, headers });
  const client = await serverAuth(),
    access = await resolveStaffAccess(client);
  if (access.kind !== 'allowed' || !['owner', 'admin', 'accountant'].includes(access.role))
    return new Response('Forbidden', { status: 403, headers });
  const p = new URL(request.url).searchParams,
    from = p.get('from'),
    to = p.get('to'),
    kind = p.get('kind');
  if (
    ['from', 'to', 'kind'].some((key) => p.getAll(key).length !== 1) ||
    !from ||
    !to ||
    !validReportRange(from, to, adenReportDate(), kind === 'finance' ? 'finance' : 'orders') ||
    (kind !== 'orders' && kind !== 'finance' && kind !== 'order-summary')
  )
    return new Response('Invalid report parameters', { status: 400, headers });
  try {
    let csv: string;
    if (kind === 'finance') {
      const r = await loadPeriodFinanceReport(client, from, to);
      if (!r.balanced) return new Response('Unbalanced period ledger', { status: 409, headers });
      csv = financeFile(r);
    } else csv = orderFile(kind, await loadOrderOperationsReport(client, from, to));
    return new Response(csv, {
      headers: {
        ...headers,
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="overback-' + kind + '-' + from + '-' + to + '.csv"',
      },
    });
  } catch {
    return new Response('Report unavailable', { status: 503, headers });
  }
}
