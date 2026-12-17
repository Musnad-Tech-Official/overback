import type { serverAuth } from '../../lib/server-auth';
import { Card, CardHeader, CardTitle, CardDescription } from '../../components/ui/card';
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
  const revenue = result.accounts
    .filter((a) => a.class === 'revenue')
    .reduce((s, a) => s - ledgerMicros(a.balance_yer), BigInt(0));
  const expense = result.accounts
    .filter((a) => a.class === 'expense')
    .reduce((s, a) => s + ledgerMicros(a.balance_yer), BigInt(0));
  const movement = activeAccounts(result);
  return (
    <>
      <Card className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">القيود المالية للفترة — ريال يمني</h2>
          <Button asChild variant="outline">
            <a href={'/reports/export?kind=finance&from=' + from + '&to=' + to} download>
              <Download aria-hidden="true" />
              تصدير التقرير المالي CSV
            </a>
          </Button>
        </div>
        <Notice>
          يعتمد التقرير على تاريخ ترحيل القيود ويشمل قيود العكس. راجع التسويات قبل اعتماد الأرباح.
        </Notice>
        {result.journal_count === '0' ? (
          <Notice>لا توجد قيود في الفترة.</Notice>
        ) : (
          <p>
            عدد القيود <bdi>{result.journal_count}</bdi> · متوازنة
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            ['صافي الإيرادات المرحلة', revenue],
            ['صافي المصروفات المرحلة', expense],
            ['الفرق المحاسبي للفترة', revenue - expense],
          ].map(([label, v]) => (
            <Card key={String(label)}>
              <CardHeader>
                <CardDescription>{String(label)}</CardDescription>
                <CardTitle className="text-xl tabular-nums">
                  <bdi>{ledgerDisplay(v as bigint)} ر.ي</bdi>
                </CardTitle>
              </CardHeader>
            </Card>
          ))}
        </div>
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
