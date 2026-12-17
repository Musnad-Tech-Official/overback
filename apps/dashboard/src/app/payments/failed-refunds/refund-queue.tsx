import { loadFailedPrepaidRefunds } from '@overback/api';
import type { serverAuth } from '../../../lib/server-auth';
import { PagePagination } from '../../../components/page-pagination';
import { OperationDialog } from '../../../components/operation-dialog';
import { EmptyState } from '../../../components/ui/empty-state';
import { Card, CardHeader, CardTitle } from '../../../components/ui/card';
import { Notice } from '../../../components/ui/notice';
import { Button } from '../../../components/ui/button';
import { Badge } from '../../../components/ui/badge';
import { Input } from '../../../components/ui/input';
import { Checkbox } from '../../../components/ui/checkbox';
import Link from '../../../components/ui/pending-link';
import { recordRefund } from './actions';

type Refund = Awaited<ReturnType<typeof loadFailedPrepaidRefunds>>['rows'][number];
const href = (page: number) => '/payments/failed-refunds?page=' + page;

function Details({ row }: { row: Refund }) {
  return (
    <div className="grid min-w-0 gap-1">
      <bdi dir="ltr" className="text-xl font-bold tabular-nums">
        {row.amount} {row.currency_code}
      </bdi>
      <span className="text-sm text-muted-foreground break-words">
        الحساب الأصلي <bdi>{row.account_label}</bdi>
      </span>
    </div>
  );
}

function RefundCard({ row, page }: { row: Refund; page: number }) {
  const paid = row.status === 'refunded',
    code = row.order_id.slice(0, 8);
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">
            طلب <bdi>{code}</bdi>
          </CardTitle>
          <Badge tone={paid ? 'success' : 'warning'}>{paid ? 'تم الاسترداد' : 'بانتظار الاسترداد'}</Badge>
        </div>
      </CardHeader>
      <Details row={row} />
      {paid ? (
        <p className="text-sm break-all">
          مرجع الاسترداد <bdi>{row.reference}</bdi>
        </p>
      ) : (
        <OperationDialog label="تسجيل الاسترداد المدفوع" title={'تسجيل استرداد الطلب ' + code}>
          <form action={recordRefund.bind(null, page)} className="grid gap-3">
            <input type="hidden" name="order" value={row.order_id} />
            <input type="hidden" name="account" value={row.account_id} />
            <Details row={row} />
            <Notice>يسجل هذا الإجراء دفعة تمت خارج النظام. تحقق من كشف الحساب لتجنب دفع المبلغ مرتين.</Notice>
            <label>
              مرجع رد الأموال
              <Input name="reference" required minLength={3} maxLength={120} dir="auto" />
            </label>
            <label>
              الملاحظات
              <Input name="note" required minLength={3} maxLength={500} />
            </label>
            <label className="operation-check">
              <Checkbox name="confirmed" value="yes" required /> دفعت كامل المبلغ فعلياً للعميل.
            </label>
            <Button type="submit" pendingLabel="جارٍ تسجيل الاسترداد…">
              تسجيل الاسترداد
            </Button>
          </form>
        </OperationDialog>
      )}
    </Card>
  );
}

export async function RefundQueue({
  client,
  page,
  focus,
}: {
  client: Awaited<ReturnType<typeof serverAuth>>;
  page: number;
  focus?: string;
}) {
  const data = await loadFailedPrepaidRefunds(client, page).catch(() => null);
  if (!data)
    return (
      <Card>
        <Notice error>تعذر تحميل قائمة الاسترداد. راجع السجل قبل تكرار أي دفعة.</Notice>
        <Button asChild variant="outline">
          <Link href={href(page)}>إعادة تحميل القائمة</Link>
        </Button>
      </Card>
    );
  const match = data.rows.find((row) => row.order_id === focus);
  const rows = match ? [match, ...data.rows.filter((row) => row !== match)] : data.rows;
  return (
    <section className="grid min-w-0 gap-3" aria-label="سجل الاسترداد">
      <h2 className="font-bold">سجل الاسترداد</h2>
      {focus && !match && (
        <Notice error>لم يظهر الطلب في هذه الصفحة. تحقّق من السجل قبل تكرار أي دفعة.</Notice>
      )}
      {match && (
        <Notice>
          طلب <bdi>{match.order_id.slice(0, 8)}</bdi> ·{' '}
          {match.status === 'refunded' ? 'تم تسجيل الاسترداد.' : 'المبلغ بانتظار الاسترداد.'}
        </Notice>
      )}
      {!rows.length && (
        <EmptyState
          title="لا توجد طلبات في هذه الصفحة"
          description="تظهر هنا الحوالات بعد إلغاء الطلب قبل الشحن أو استلامه في المخزن بعد فشل التوصيل."
        />
      )}
      {rows.map((row) => (
        <RefundCard key={row.order_id} row={row} page={page} />
      ))}
      <PagePagination
        page={page}
        previousHref={page > 0 ? href(page - 1) : undefined}
        nextHref={data.more && page < 10000 ? href(page + 1) : undefined}
      />
    </section>
  );
}
