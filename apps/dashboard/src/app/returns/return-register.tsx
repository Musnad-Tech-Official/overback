import { PagePagination } from '../../components/page-pagination';
import { PageToolbar } from '../../components/page-toolbar';
import { PageSummary } from '../../components/page-summary';
import { Checkbox } from '../../components/ui/checkbox';
import { EmptyState } from '../../components/ui/empty-state';
import { Badge } from '../../components/ui/badge';
import { displayDecimal } from '../../lib/display-decimal';
import { Plus } from 'lucide-react';
import { OperationDialog } from '../../components/operation-dialog';
import Link from '../../components/ui/pending-link';
import { Button } from '../../components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Notice } from '../../components/ui/notice';
import type { loadCustomerReturns, loadPartialReturnDetails } from '@overback/api';
import { reviewReturn } from './actions';
import { PartialInspection } from './partial-inspection';
const labels = {
  requested: 'بانتظار المراجعة',
  approved: 'بانتظار استلام البضاعة',
  rejected: 'مرفوض',
  received: 'بانتظار دفع الاسترداد',
  refunded: 'تم الاسترداد',
};
type Props = {
  focus?: string;
  page: number;
  manage: boolean;
  stock: boolean;
  finance: boolean;
  partialEnabled: boolean;
  data: Awaited<ReturnType<typeof loadCustomerReturns>> | null;
  partialDetails: Awaited<ReturnType<typeof loadPartialReturnDetails>> | null;
};
export function ReturnRegister({
  focus,
  page,
  manage,
  stock,
  finance,
  partialEnabled,
  data,
  partialDetails,
}: Props) {
  const current = data?.rows.find((r) => r.id === focus);
  return (
    <>
      {focus && data && (
        <Notice error={!current}>
          {current
            ? 'حالة المرتجع الآن · ' + labels[current.status]
            : 'لم يظهر المرتجع في هذه الصفحة. تحقق من السجل قبل تكرار العملية.'}
        </Notice>
      )}
      <PageToolbar title="سجل المرتجعات" description="الأعداد تخص الصفحة الحالية.">
        {manage && (
          <Button asChild size="sm">
            <Link href="/returns?new=1">
              <Plus aria-hidden="true" />
              مرتجع جديد
            </Link>
          </Button>
        )}
      </PageToolbar>
      {data && (
        <PageSummary
          items={[
            { label: 'بانتظار المراجعة', value: data.rows.filter((r) => r.status === 'requested').length },
            { label: 'بانتظار الاستلام', value: data.rows.filter((r) => r.status === 'approved').length },
            { label: 'بانتظار الاسترداد', value: data.rows.filter((r) => r.status === 'received').length },
          ]}
        />
      )}
      {!data ? (
        <Notice error>تعذر تحميل المرتجعات.</Notice>
      ) : data.rows.length === 0 ? (
        <EmptyState
          title="لا توجد مرتجعات."
          description="ستظهر هنا طلبات الإرجاع وحالاتها."
          action={
            manage ? (
              <Button asChild>
                <Link href="/returns?new=1">مرتجع جديد</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="!p-0 !gap-0 divide-y divide-border">
          {data.rows.map((r) => {
            const partial = partialDetails?.find((d) => d.id === r.id);
            return (
              <article key={r.id} className="grid min-w-0 gap-2 p-3">
                <CardHeader>
                  <div className="flex flex-wrap justify-between gap-2">
                    <CardTitle className="text-base">مرتجع {r.id.slice(0, 8)}</CardTitle>
                    <Badge
                      tone={
                        r.status === 'refunded' ? 'success' : r.status === 'rejected' ? 'danger' : 'warning'
                      }
                    >
                      {labels[r.status]}
                    </Badge>
                  </div>
                  <CardDescription>
                    الطلب: <bdi>{r.order_id.slice(0, 8)}</bdi>
                  </CardDescription>
                </CardHeader>
                {manage && (
                  <Button asChild variant="outline">
                    <Link href={'/orders?order=' + r.order_id}>عرض الطلب الأصلي</Link>
                  </Button>
                )}
                <CardContent className="grid gap-2">
                  <p className="text-sm break-words">{r.reason}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">مبلغ الاسترداد المسجل</span>
                    <bdi className="text-base font-bold tabular-nums">
                      {displayDecimal(r.refund_amount)} {r.currency_code}
                    </bdi>
                  </div>
                </CardContent>
                {partial && (
                  <>
                    <Notice>مرتجع جزئي</Notice>
                    {partial.lines.map((l) => (
                      <p key={l.variant_id}>
                        {l.product_name} — {l.variant_name} × {l.quantity}
                      </p>
                    ))}
                  </>
                )}
                {partialEnabled && partialDetails === null && (
                  <Notice error>تعذر التحقق من تفاصيل المرتجع. أعد التحميل قبل المتابعة.</Notice>
                )}
                {partialDetails !== null &&
                  ((r.status === 'requested' && manage) ||
                    (r.status === 'approved' && stock && !partial && partialDetails !== null) ||
                    (r.status === 'received' && finance && r.refund_account_id)) && (
                    <OperationDialog
                      label={
                        r.status === 'requested'
                          ? 'مراجعة المرتجع'
                          : r.status === 'approved'
                            ? 'استلام المرتجع'
                            : 'تسجيل الاسترداد'
                      }
                    >
                      <form action={reviewReturn} className="grid gap-3">
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="page" value={page} />
                        <div className="grid gap-1 rounded-xl bg-muted p-3">
                          <p>
                            مرتجع <bdi>{r.id.slice(0, 8)}</bdi> · طلب <bdi>{r.order_id.slice(0, 8)}</bdi>
                          </p>
                          <bdi dir="ltr" className="font-bold tabular-nums">
                            {displayDecimal(r.refund_amount)} {r.currency_code}
                          </bdi>
                          {partial?.lines.map((line) => (
                            <p key={line.variant_id}>
                              {line.product_name} · {line.variant_name} × {line.quantity}
                            </p>
                          ))}
                        </div>
                        {r.status === 'received' && (
                          <>
                            <input type="hidden" name="account" value={r.refund_account_id ?? ''} />
                            <label>
                              مرجع عملية الدفع الفعلي
                              <Input name="reference" required minLength={3} maxLength={120} />
                            </label>
                          </>
                        )}
                        <label>
                          ملاحظات العملية
                          <Input name="note" required minLength={3} maxLength={500} />
                        </label>
                        <label className="operation-check">
                          <Checkbox name="confirmed" value="yes" required />{' '}
                          {r.status === 'received'
                            ? 'أؤكد دفع مبلغ الاسترداد فعليًا للعميل.'
                            : r.status === 'approved'
                              ? 'أؤكد استلام كامل المنتجات وفحصها فعليًا.'
                              : 'أؤكد مراجعة الطلب والقرار.'}
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {r.status === 'requested' ? (
                            <>
                              <Button name="action" value="approve" type="submit">
                                اعتماد الطلب
                              </Button>
                              <Button name="action" value="reject" type="submit" variant="outline">
                                رفض
                              </Button>
                            </>
                          ) : r.status === 'approved' ? (
                            <>
                              <Button name="action" value="restock" type="submit">
                                استلام كامل صالح للبيع
                              </Button>
                              <Button name="action" value="discard" type="submit" variant="outline">
                                استلام كامل غير صالح للبيع
                              </Button>
                            </>
                          ) : (
                            <Button name="action" value="refund" type="submit">
                              تسجيل الاسترداد المدفوع
                            </Button>
                          )}
                        </div>
                      </form>
                    </OperationDialog>
                  )}
                {partial && r.status === 'approved' && stock && (
                  <OperationDialog label="فحص المرتجع الجزئي" title={'فحص المرتجع ' + r.id.slice(0, 8)}>
                    <PartialInspection detail={partial} page={page} />
                  </OperationDialog>
                )}
                {r.status === 'received' && finance && !r.refund_account_id && (
                  <Notice>يجب تسوية التحصيل في الحساب الأصلي قبل الاسترداد.</Notice>
                )}
              </article>
            );
          })}
        </Card>
      )}
      <PagePagination
        page={page}
        previousHref={page > 0 ? '/returns?page=' + (page - 1) : undefined}
        nextHref={data?.more && page < 10000 ? '/returns?page=' + (page + 1) : undefined}
      />
    </>
  );
}
