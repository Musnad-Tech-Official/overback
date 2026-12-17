import { Checkbox } from '../../../components/ui/checkbox';
import { redirect } from 'next/navigation';
import { AdminShell } from '../../../components/admin-shell';
import { Button } from '../../../components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../../components/ui/card';
import { RefundQueue } from './refund-queue';
import { PageToolbar } from '../../../components/page-toolbar';

import { OperationDialog } from '../../../components/operation-dialog';
import { Suspense } from 'react';
import { ModuleLoading } from '../../../components/module-loading';
import { ArrowRight } from 'lucide-react';
import { Input } from '../../../components/ui/input';
import { Notice } from '../../../components/ui/notice';
import Link from '../../../components/ui/pending-link';
import { serverAuth, hasAuthConfig } from '../../../lib/server-auth';
import { resolveStaffAccess } from '../../../lib/staff-access';
import { loadTransferQueue } from '@overback/api';
import { FinanceNavigation } from '../../../components/workspace-navigation';
import { cancelPaidOrder } from './actions';
import { returnFailureMessage } from '../../../lib/return-feedback';
import { idSchema } from '@overback/validation';
export const dynamic = 'force-dynamic';
export default async function FailedRefunds({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; failure?: string; focus?: string; order?: string }>;
}) {
  if (!hasAuthConfig() || process.env.OVERBACK_FAILED_PREPAID_REFUNDS_ENABLED !== 'true')
    redirect('/payments');
  const client = await serverAuth(),
    access = await resolveStaffAccess(client);
  if (access.kind !== 'allowed' || !['owner', 'admin', 'accountant'].includes(access.role)) redirect('/');
  const p = await searchParams,
    page = /^\d{1,5}$/.test(p.page ?? '') ? Math.min(10000, Number(p.page)) : 0;
  return (
    <AdminShell
      title="استرداد الطلبات غير المسلمة"
      role={access.role}
      owner={access.role === 'owner'}
      catalog={access.role !== 'accountant'}
      inventory={access.role !== 'accountant'}
      orders={access.role !== 'accountant'}
      payments
      active="payments"
    >
      <FinanceNavigation active="refunds" />
      <PageToolbar
        title="استرداد الطلبات غير المسلمة"
        pageHeading
        description="متابعة رد المبالغ المدفوعة من الحساب الأصلي."
      >
        <Button asChild variant="outline" size="sm">
          <Link href="/payments">
            <ArrowRight aria-hidden="true" />
            المدفوعات
          </Link>
        </Button>
      </PageToolbar>
      {p.failure && <Notice error>{returnFailureMessage(p.failure)}</Notice>}
      <Card className="grid gap-3">
        <CardHeader>
          <CardTitle className="text-base">إلغاء طلب محوّل قبل الشحن</CardTitle>
          <CardDescription>لا يرسل الإلغاء أي أموال للعميل.</CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense key={p.order ?? 'none'} fallback={<ModuleLoading />}>
            <Cancellation client={client} order={p.order} />
          </Suspense>
        </CardContent>
      </Card>
      <Suspense key={page + ':' + (p.focus ?? '')} fallback={<ModuleLoading />}>
        <RefundQueue client={client} page={page} focus={idSchema.safeParse(p.focus).data} />
      </Suspense>
    </AdminShell>
  );
}
async function Cancellation({
  client,
  order,
}: {
  client: Awaited<ReturnType<typeof serverAuth>>;
  order?: string;
}) {
  const id = idSchema.safeParse(order);
  const back = (
    <Button asChild variant="outline">
      <Link href="/payments?tab=review&status=verified">اختيار تحويل معتمد</Link>
    </Button>
  );
  if (!id.success)
    return (
      <div className="grid gap-2">
        <p className="text-sm text-muted-foreground">
          اختر الطلب من قائمة الحوالات المعتمدة بدل كتابة معرفه. يتحقق النظام من أهلية الإلغاء قبل تسجيله.
        </p>
        {back}
      </div>
    );
  const queue = await loadTransferQueue(client, 0, 'verified', id.data).catch(() => null);
  const t = queue?.rows.find((row) => row.order_id === id.data);
  if (!t)
    return (
      <div className="grid gap-2">
        <Notice error>تعذر التحقق من حوالة معتمدة للطلب المحدد.</Notice>
        {back}
      </div>
    );
  return (
    <div className="grid gap-3">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">طلب {t.order_id.slice(0, 8)}</CardTitle>
          <CardDescription>
            {t.destination_snapshot.provider} · {t.verified_amount} {t.currency_code}
          </CardDescription>
        </CardHeader>
        <p className="text-sm">
          مرجع التحويل: <bdi>{t.verified_reference}</bdi>
        </p>
      </Card>
      <Notice>تأكد من عدم خروج الشحنة. يتحقق النظام من أهلية الطلب عند الإلغاء.</Notice>
      <div className="flex flex-wrap gap-2">
        {back}
        <OperationDialog label="مراجعة إلغاء الطلب المحدد">
          <form action={cancelPaidOrder} className="grid gap-3">
            <input type="hidden" name="order" value={t.order_id} />
            <p>
              طلب <bdi>{t.order_id.slice(0, 8)}</bdi> ·{' '}
              <bdi>
                {t.verified_amount} {t.currency_code}
              </bdi>
            </p>
            <Notice>سيُحرر حجز البضاعة. يبقى المبلغ مستحقًا للعميل حتى ردّه من الحساب الأصلي.</Notice>
            <label>
              سبب الإلغاء
              <Input name="note" required minLength={3} maxLength={500} />
            </label>
            <label className="operation-check">
              <Checkbox name="confirmed" value="yes" required /> أؤكد إلغاء الطلب بالتنسيق مع العميل والمخزن.
            </label>
            <Button type="submit" variant="danger" pendingLabel="جارٍ الإلغاء…">
              تأكيد إلغاء الطلب
            </Button>
          </form>
        </OperationDialog>
      </div>
    </div>
  );
}
