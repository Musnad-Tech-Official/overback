import { periodResult } from '../../lib/period-result';
import type { serverAuth } from '../../lib/server-auth';
import { Card } from '../../components/ui/card';
import { ResponsiveRecords } from '../../components/responsive-records';
import { Download } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Notice } from '../../components/ui/notice';
import { loadPeriodFinanceReport } from '@overback/api';
import { ledgerMicros, ledgerDisplay } from '@overback/validation';
import { activeAccounts } from '../../lib/report-files';
export async function FinanceBody({
  client,
  from,
  to,
}: {
  client: Awaited<ReturnType<typeof serverAuth>>;
  from: string;
  to: string;
}) {
  const result = await loadPeriodFinanceReport(client, from, to).catch(() => null);
  if (!result) return <Notice error>تعذر تحميل التقرير المالي للفترة.</Notice>;
  if (!result.balanced) return <Notice error>القيود غير متوازنة. لا تعتمد التقرير قبل المراجعة.</Notice>;
  const { revenue, delivery, cost, otherExpenses, net } = periodResult(result.accounts);
  const breakdown = [
    ['صافي الإيرادات', revenue],
    ['منها إيرادات التوصيل', delivery],
    ['تكلفة البضاعة المباعة', cost],
    ['المصروفات الأخرى', otherExpenses],
  ] as const;
  const movement = activeAccounts(result);
  return (
    <>
      <Card className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">الأرباح والتكاليف</h2>
          <Button asChild variant="outline">
            <a href={'/reports/export?kind=finance&from=' + from + '&to=' + to} download>
              <Download aria-hidden="true" />
              تصدير التقرير المالي CSV
            </a>
          </Button>
        </div>
        {result.journal_count === '0' ? (
          <Notice>لا توجد قيود في الفترة.</Notice>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted p-3">
              <h3 className="font-semibold">{net < BigInt(0) ? 'صافي الخسارة' : net > BigInt(0) ? 'صافي الربح' : 'نتيجة الفترة'}</h3>
              <bdi dir="ltr" className="break-all text-xl font-bold tabular-nums">{ledgerDisplay(net < BigInt(0) ? -net : net)} ر.ي</bdi>
            </div>
            <dl className="grid gap-2">
              {breakdown.map(([label, value]) => (
                <div key={label} className={'flex flex-wrap justify-between gap-2 ' + (label.startsWith('منها') ? 'ps-4 text-xs text-muted-foreground' : 'text-sm')}>
                  <dt>{label}</dt>
                  <dd className="break-all font-medium tabular-nums"><bdi dir="ltr">{ledgerDisplay(value)}</bdi> ر.ي</dd>
                </div>
              ))}
            </dl>
            <p className="text-xs leading-5 text-muted-foreground">
              حسب <bdi>{result.journal_count}</bdi> قيدًا مرحّلًا بتوقيت عدن، بما فيها القيود العكسية. لا تشمل النتيجة أي تكلفة أو مصروف لم يُسجّل.
            </p>
          </>
        )}
      </Card>
      {movement.length > 0 && (
        <Card className="grid gap-3">
          <h2 className="font-bold">حركة الحسابات خلال الفترة</h2>
          <ResponsiveRecords
            label="حركة الحسابات"
            titleLabel="الحساب"
            columns={['مدين (ر.ي)', 'دائن (ر.ي)', 'صافي الحركة (ر.ي)']}
            rows={movement.map((a) => ({
              id: a.code,
              title: a.name_ar,
              subtitle: <bdi>{a.code}</bdi>,
              fields: [
                { label: 'مدين (ر.ي)', value: <bdi>{ledgerDisplay(ledgerMicros(a.debit_yer))}</bdi> },
                { label: 'دائن (ر.ي)', value: <bdi>{ledgerDisplay(ledgerMicros(a.credit_yer))}</bdi> },
                {
                  label: 'صافي الحركة (ر.ي)',
                  value: <bdi>{ledgerDisplay(ledgerMicros(a.balance_yer))}</bdi>,
                },
              ],
            }))}
          />
        </Card>
      )}
    </>
  );
}
