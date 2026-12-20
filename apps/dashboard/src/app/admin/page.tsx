import Link from 'next/link'
import { Suspense } from 'react'
import { ChevronLeft, Plus, ReceiptText, ShoppingBag, TrendingUp, Wallet } from 'lucide-react'
import { orderStatusLabels } from '@overback/api'
import { ledgerDisplay } from '@overback/validation'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { overview, periods } from '@/console/home/data'
import { decimal, Distribution, Sales, units } from '@/console/home/charts'
import { read, type PageProps } from '@/console/params'
import { requireManager } from '@/console/access'

const date = new Intl.DateTimeFormat('ar-YE', { day: 'numeric', month: 'short', timeZone: 'Asia/Aden' })

export default async function Home({ searchParams }: PageProps) {
  await requireManager()
  const query = await searchParams
  const options = periods()
  const range = options.find(p => p.key === read(query, 'period')) ?? options[0]!
  return <>
    {read(query, 'status') === 'logout-failed' && <p role="alert">تعذر تسجيل الخروج. حاول مجددًا.</p>}
    <div className="flex flex-wrap items-center justify-between gap-3">
      <nav aria-label="فترة الملخص" className="inline-flex rounded-lg border bg-card p-1">
        {options.map(p => <Button key={p.key} asChild variant={p === range ? 'default' : 'ghost'} size="sm">
          <Link href={'/admin?period=' + p.key} aria-current={p === range ? 'date' : undefined} prefetch={false}>{p.label}</Link>
        </Button>)}
      </nav>
      <Button asChild size="sm" className="h-10"><Link href="/admin/inventory/new"><Plus />إضافة صنف</Link></Button>
    </div>
    <Suspense key={range.key} fallback={<div role="status" aria-label="جارٍ تحميل الإحصائيات" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[1,2,3,4].map(n => <Skeleton key={n} className="h-28 bg-card" />)}
    </div>}>
      <Summary {...range} />
    </Suspense>
  </>
}

async function Summary({ from, to, label }: { from: string; to: string; label: string }) {
  const { report, result, enabled, counts, pending, ready, failed, orders } = await overview(from, to)
  const money = (value?: bigint) => value === undefined ? '—' : <><bdi>{decimal(ledgerDisplay(value))}</bdi> <small>ر.ي</small></>
  const metrics = [
    ['مبيعات الطلبات المسلّمة', TrendingUp, !report ? '—' : !report.summary.length ? '0' : report.summary.map(r =>
      <div key={r.currency}><bdi>{decimal(r.deliveredGross)}</bdi> <small>{units[r.currency]}</small></div>)],
    ['صافي الربح', Wallet, money(result?.net)],
    ['المصروفات', ReceiptText, money(result?.otherExpenses)],
    ['الطلبات', ShoppingBag, counts?.total.toString() ?? '—']
  ] as const
  const tasks = [
    ['بانتظار التأكيد', 'pending_confirmation', pending],
    ['جاهزة للشحن', 'ready_for_dispatch', ready],
    ['تعذر التوصيل', 'delivery_failed', failed]
  ] as const
  return <>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {metrics.map(([name, Icon, value]) => <Card key={name} data-metric={name}>
        <div className="flex items-center justify-between gap-1 text-xs text-muted-foreground sm:text-sm">{name}<Icon className="size-4 shrink-0" /></div>
        <strong className="wrap-anywhere text-lg sm:text-2xl">{value}</strong>
      </Card>)}
    </div>
    {(!report || !result) && <p role="status">{enabled ? 'بعض أرقام الفترة غير متاحة.' : 'التقارير غير مفعّلة.'}</p>}
    {tasks.some(([, , count]) => count !== 0) && <div className="flex flex-wrap items-center gap-2">
      <h2 className="me-2">تحتاج انتباهك</h2>
      {tasks.map(([name, status, count]) => count !== 0 && <Button key={status} asChild size="sm" variant="outline">
        <Link href={'/admin/orders?status=' + status}>{name}<b className="text-primary">{count ?? '—'}</b></Link>
      </Button>)}
    </div>}
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(240px,1fr)]">
      <Card><div className="flex items-center justify-between"><h2>حركة المبيعات</h2><small>آخر 7 أيام</small></div>
        <Sales series={report?.charts ?? null} />
      </Card>
      <Card><div className="flex items-center justify-between"><h2>حالات الطلبات</h2><small>{label}</small></div>
        <Distribution counts={counts} />
      </Card>
    </div>
    <Card>
      <div className="flex items-center justify-between"><h2>آخر الطلبات</h2>
        <Button size="sm" variant="link" asChild><Link href="/admin/orders">عرض الكل<ChevronLeft /></Link></Button>
      </div>
      <div className="divide-y">{!orders ? <p role="alert">تعذر جلب الطلبات.</p> : !orders.length ? <p>لا توجد طلبات بعد.</p> :
        orders.map(o => <Link key={o.id} className="flex flex-wrap items-center gap-3 py-3 hover:text-primary" href={'/admin/orders/' + o.id} prefetch={false}>
          <b>طلب <bdi>{o.order_number ? 'OB-' + o.order_number : o.id.slice(0, 8)}</bdi></b>
          <span className="text-xs text-muted-foreground">{date.format(new Date(o.created_at))}</span>
          <span className="ms-auto text-xs">{orderStatusLabels[o.status]}</span><ChevronLeft size={15} />
        </Link>)}</div>
    </Card>
  </>
}
