import type { StoreOverviewData } from '@/lib/store-overview'
import type { overview } from './data'

export const units: Record<string, string> = { YER: 'ر.ي', SAR: 'ر.س', USD: 'دولار' }
export const decimal = (value: string) => value.replace(/\.00$/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',')
const weekday = new Intl.DateTimeFormat('ar-YE', { weekday: 'short', timeZone: 'Asia/Aden' })

export function Sales({ series }: { series: StoreOverviewData['charts'] }) {
  if (!series) return <p>بيانات المبيعات اليومية غير متاحة.</p>
  if (!series.length) return <p className="m-auto py-8">لا توجد مبيعات خلال آخر سبعة أيام.</p>
  return series.map(({ currency, points, maximum }) => {
    const id = 'sales-' + currency
    const path = points.map(p => [p.x, p.y].join(',')).join(' ')
    return <figure key={id} className="grid gap-2">
      <figcaption className="flex justify-between text-xs text-muted-foreground">
        <span>{units[currency]} · {currency}</span><span>الأعلى <bdi>{decimal(maximum)}</bdi></span>
      </figcaption>
      <svg viewBox="0 0 320 102" role="img" aria-label={'حركة المبيعات ' + currency} className="w-full text-primary" preserveAspectRatio="none" height={138}>
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".18" /><stop offset="1" stopColor="currentColor" stopOpacity=".01" />
        </linearGradient></defs>
        {[20,44,68,92].map(y => <line key={y} x1="16" x2="304" y1={y} y2={y} stroke="var(--border)" strokeDasharray="3 3" />)}
        <polygon points={'16,92 ' + path + ' 304,92'} fill={'url(#' + id + ')'} />
        <polyline points={path} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        {points.map(p => <circle key={p.day} cx={p.x} cy={p.y} r="2.2" fill="var(--surface)" stroke="currentColor">
          <title>{[p.day, p.value, currency].join(' ')}</title>
        </circle>)}
      </svg>
      <div dir="ltr" className="flex justify-between gap-1 text-center text-xs">
        {points.map(p => <div key={p.day} className="min-w-0 flex-1">
          <span className="text-muted-foreground">{weekday.format(new Date(p.day))}</span>
          <bdi className="block wrap-anywhere">{decimal(p.value)}</bdi>
        </div>)}
      </div>
    </figure>
  })
}

export function Distribution({ counts }: Pick<Awaited<ReturnType<typeof overview>>, 'counts'>) {
  if (!counts) return <p>لم تتوفر إحصائيات الطلبات.</p>
  if (!counts.total) return <p>لا توجد طلبات في الفترة المحددة.</p>
  const parts = [
    ['تم التسليم', counts.delivered, 'var(--success)'],
    ['ملغاة', counts.cancelled, 'var(--danger)'],
    ['حالات أخرى', counts.other, 'var(--primary)']
  ] as const
  const percent = (n: bigint) => Number(n * BigInt(10000) / counts.total) / 100
  const a = percent(counts.delivered), b = percent(counts.delivered + counts.cancelled)
  const background = 'conic-gradient(var(--success) 0 '+a+'%, var(--danger) '+a+'% '+b+'%, var(--primary) '+b+'% 100%)'
  return <div className="my-auto grid gap-5">
    <div aria-hidden className="mx-auto grid size-36 place-items-center rounded-full" style={{ background }}>
      <div className="grid size-28 place-content-center rounded-full bg-card text-center">
        <strong className="text-xl">{counts.total.toString()}</strong><small>إجمالي الطلبات</small>
      </div>
    </div>
    <dl className="grid gap-3">{parts.map(([label, count, color]) =>
      <div className="flex justify-between" key={label}>
        <dt className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: color }} />{label}</dt>
        <dd>{count.toString()}</dd>
      </div>
    )}</dl>
  </div>
}
