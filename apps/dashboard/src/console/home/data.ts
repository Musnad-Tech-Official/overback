import { loadPeriodFinanceReport, loadRecentOrderSummaries } from '@overback/api'
import { periodResult } from '@/lib/period-result'
import { loadStoreOverview } from '@/lib/store-overview'
import { reportPresets } from '@/lib/report-export'
import { requireManager } from '../access'

export const periods = () => reportPresets().filter(p => ['today', 'week', 'month'].includes(p.key))

export async function overview(from: string, to: string) {
  const { db } = await requireManager()
  const enabled = process.env.OVERBACK_REPORTS_ENABLED === 'true'
  const count = async (status: string) => {
    const result = await db.from('customer_orders').select('id', { count: 'exact', head: true }).eq('status', status)
    return result.error ? null : result.count
  }
  const [report, finance, orders, pending, ready, failed] = await Promise.all([
    enabled ? loadStoreOverview(db, from, to).catch(() => null) : null,
    enabled ? loadPeriodFinanceReport(db, from, to).catch(() => null) : null,
    loadRecentOrderSummaries(db, process.env.OVERBACK_ORDER_DISPLAY_ENABLED === 'true').catch(() => null),
    count('pending_confirmation'), count('ready_for_dispatch'), count('delivery_failed')
  ])
  const result = finance?.balanced ? periodResult(finance.accounts) : null
  const counts = report?.summary.reduce((out, row) => ({
    total: out.total + BigInt(row.total),
    delivered: out.delivered + BigInt(row.delivered),
    cancelled: out.cancelled + BigInt(row.cancelled),
    other: out.other + BigInt(row.other)
  }), { total: BigInt(0), delivered: BigInt(0), cancelled: BigInt(0), other: BigInt(0) })
  return { enabled, report, result, orders, counts, pending, ready, failed }
}
