import {formatDecimal, type StoreOverviewData} from '../lib/store-overview';
import {Card, CardHeader, CardTitle, CardDescription} from './ui/card';

export async function SalesTrend({report}: {report: Promise<StoreOverviewData | null>}) {
  const charts = (await report)?.charts;
  return (
    <Card className="ob-overview-card">
      <CardHeader>
        <CardTitle>أداء المبيعات</CardTitle>
        <CardDescription>
          قيمة الطلبات المسلّمة قبل الاسترداد، حسب يوم إنشاء الطلب في اليمن.
          آخر ٧ أيام حتى نهاية الفترة المختارة.
        </CardDescription>
      </CardHeader>
      {!charts ? <CardDescription>تعذر تحميل بيانات المخطط.</CardDescription>
        : !charts.length ? <CardDescription>لا توجد طلبات في الأيام السبعة المعروضة.</CardDescription>
        : charts.map(({currency, maximum, points}) => {
          const line = points.map(({x,y}) => [x,y].join(',')).join(' ');
          const description = points.map(p => p.day + ' ' + formatDecimal(p.value)).join('، ');
          return (
            <div key={currency} className="grid gap-1">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>{currency}</span>
                <span>أعلى يوم <bdi>{formatDecimal(maximum)}</bdi></span>
              </div>
              <svg viewBox="0 0 320 105" className="w-full" role="img"
                aria-label={'مخطط قيمة الطلبات المسلمة ' + currency + '، ' + description}>
                <path d="M16 20H304 M16 56H304 M16 92H304" stroke="var(--border)" fill="none"/>
                <polygon points={line + ' 304,92 16,92'} fill="var(--brand)" opacity=".08"/>
                <polyline points={line} stroke="var(--brand)" strokeWidth="2.5"
                  strokeLinejoin="round" strokeLinecap="round" fill="none"/>
                {points.map(p => (
                  <circle key={p.day} cx={p.x} cy={p.y} r="3" fill="var(--brand)">
                    <title>{`${p.day} · ${formatDecimal(p.value)} ${currency}`}</title>
                  </circle>
                ))}
              </svg>
              <div dir="ltr" className="flex justify-between text-xs text-muted-foreground">
                <span>{points[0]?.day.slice(5)}</span><span>{points.at(-1)?.day.slice(5)}</span>
              </div>
            </div>
          );
        })}
    </Card>
  );
}
