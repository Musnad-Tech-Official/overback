import type { serverAuth } from '../../lib/server-auth';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/card';
import { ResponsiveRecords } from '../../components/responsive-records';
import { Download } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Notice } from '../../components/ui/notice';
import { loadOrderOperationsReport, orderStatusLabels } from '@overback/api';
import { EmptyState } from '../../components/ui/empty-state';
import { summarizeOrderOperations } from '../../lib/order-operations-summary';
export async function ReportBody({
  client,
  from,
  to,
}: {
  client: Awaited<ReturnType<typeof serverAuth>>;
  from: string;
  to: string;
}) {
  const result = await loadOrderOperationsReport(client, from, to).catch(() => null);
  if (!result) return <Notice error>تعذر تحميل التقرير. تحقق من الاتصال والفترة.</Notice>;
  let summary: ReturnType<typeof summarizeOrderOperations>;
  try {
    summary = summarizeOrderOperations(result.rows);
  } catch {
    return <Notice error>بيانات التقرير غير متسقة. لا تعتمد النتائج.</Notice>;
  }
  return (
    <>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">الطلبات المنشأة خلال الفترة</h2>
          <Button asChild variant="outline">
            <a href={'/reports/export?kind=orders&from=' + from + '&to=' + to} download>
              <Download aria-hidden="true" />
              تصدير الطلبات CSV
            </a>
          </Button>
        </div>
        <strong className="text-3xl tabular-nums">
          {result.rows.reduce((n, r) => n + BigInt(r.order_count), BigInt(0)).toString()}
        </strong>
      </Card>
      {summary.length > 0 && (
        <Card className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold">ملخص الطلبات حسب العملة</h2>
            <Button asChild variant="outline">
              <a href={'/reports/export?kind=order-summary&from=' + from + '&to=' + to} download>
                <Download aria-hidden="true" />
                تصدير ملخص الطلبات CSV
              </a>
            </Button>
          </div>
          <Notice>
            تُعرض الحالة الحالية لكل طلب. القيم تشمل التوصيل قبل الاسترداد ولا تمثّل صافي الإيراد أو المبالغ
            المحصّلة.
          </Notice>
          <div className="grid gap-3 lg:grid-cols-3">
            {summary.map((r) => (
              <Card key={r.currency}>
                <CardHeader>
                  <CardDescription>إجمالي قيمة الطلبات · {r.currency}</CardDescription>
                  <CardTitle className="text-xl tabular-nums">
                    <bdi dir="ltr">
                      {r.gross} {r.currency}
                    </bdi>
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-2 text-sm">
                  {[
                    ['الطلبات', r.total],
                    ['المسلّمة', r.delivered],
                    ['الملغاة', r.cancelled],
                    ['الحالات الأخرى', r.other],
                    ['عند الاستلام', r.cod],
                    ['تحويل يدوي', r.transfer],
                    ['قيمة المسلّمة', r.deliveredGross + ' ' + r.currency],
                    ['قيمة الملغاة', r.cancelledGross + ' ' + r.currency],
                  ].map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-2">
                      <span className="text-muted-foreground">{label}</span>
                      <bdi>{value}</bdi>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ))}
          </div>
        </Card>
      )}
      {!result.rows.length ? (
        <EmptyState title="لا توجد طلبات في الفترة المحددة." description="اختر فترة أخرى." />
      ) : (
        ['YER', 'SAR', 'USD']
          .filter((c) => result.rows.some((r) => r.currency_code === c))
          .map((currency) => (
            <Card key={currency} className="grid gap-3">
              <h2 className="font-bold">الطلبات — {currency}</h2>
              <ResponsiveRecords
                label={'الطلبات — ' + currency}
                titleLabel="الحالة"
                columns={['طريقة الدفع', 'العدد', 'القيمة']}
                rows={result.rows
                  .filter((r) => r.currency_code === currency)
                  .map((r) => ({
                    id: r.status + ':' + r.payment_method,
                    title: orderStatusLabels[r.status],
                    fields: [
                      {
                        label: 'طريقة الدفع',
                        value: r.payment_method === 'cash_on_delivery' ? 'دفع عند الاستلام' : 'تحويل يدوي',
                      },
                      { label: 'العدد', value: <bdi>{r.order_count}</bdi> },
                      {
                        label: 'القيمة',
                        value: (
                          <bdi>
                            {r.gross_order_value} {currency}
                          </bdi>
                        ),
                      },
                    ],
                  }))}
              />
            </Card>
          ))
      )}
    </>
  );
}
