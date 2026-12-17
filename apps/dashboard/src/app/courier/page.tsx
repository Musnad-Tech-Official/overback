import { Disclosure, DisclosureTrigger, DisclosureContent } from '../../components/ui/disclosure';
import { PanelTop, Truck, History, CreditCard, Phone, MapPin, CheckCircle2 } from 'lucide-react';
import { Suspense } from 'react';
import { ModuleLoading } from '../../components/module-loading';
import Link from '../../components/ui/pending-link';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { Brand } from '../../components/brand';
import { ThemeSwitch } from '../../components/theme-switch';
import { Button } from '../../components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { PagePagination } from '../../components/page-pagination';
import { Notice } from '../../components/ui/notice';
import { SubmitButton } from '../../components/ui/submit-button';
import { serverAuth, hasAuthConfig } from '../../lib/server-auth';
import { resolveStaffAccess } from '../../lib/staff-access';
import {
  courierView,
  courierRows,
  courierPhone,
  courierCustody,
  type CourierView,
} from '../../lib/courier-workspace';
import {
  loadCourierQueue,
  loadCourierWorkspaceQueue,
  loadCourierWorkspaceSummary,
  orderStatusLabels,
} from '@overback/api';
import { DeliveryForm } from './delivery-form';
import { logout } from '../actions';
import { InstallDashboard } from '../../components/dashboard-pwa';
import { CourierRefresh } from './refresh';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'أوفر باك | المندوب', manifest: '/dashboard.webmanifest' };
const tabs: ReadonlyArray<[CourierView, string]> = [
  ['all', 'الكل'],
  ['tasks', 'مهامي'],
  ['history', 'السجل'],
  ['cash', 'العهدة'],
];
export default async function CourierPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; result?: string; view?: string }>;
}) {
  if (!hasAuthConfig()) redirect('/');
  const client = await serverAuth(),
    access = await resolveStaffAccess(client);
  if (access.kind !== 'allowed' || access.role !== 'courier') redirect('/');
  const p = await searchParams,
    page = /^\d{1,5}$/.test(p.page ?? '') ? Math.min(Number(p.page), 10000) : 0,
    enabled = process.env.OVERBACK_DISPATCH_TEST_ENABLED === 'true',
    view = courierView(
      p.view ?? (process.env.OVERBACK_COURIER_WORKSPACE_ENABLED === 'true' ? 'tasks' : 'all'),
    );
  const href = (v: CourierView, n = 0) => '/courier?view=' + v + '&page=' + n;
  return (
    <div className="courier-shell">
      <header className="courier-header">
        <Brand compact />
        <div className="flex items-center gap-2">
          <ThemeSwitch compact />
          <form action={logout}>
            <SubmitButton variant="outline">خروج</SubmitButton>
          </form>
        </div>
      </header>
      <main className="courier-main">
        <div className="courier-intro">
          <div>
            <h1>مهام التوصيل</h1>
          </div>
          <CourierRefresh />
        </div>
        <Disclosure className="courier-install-settings">
          <DisclosureTrigger>إعدادات التطبيق وتثبيته</DisclosureTrigger>
          <DisclosureContent>
            <InstallDashboard label="تثبيت تطبيق المندوب" />
          </DisclosureContent>
        </Disclosure>
        {!enabled && <Notice>وضع المعاينة — تسجيل نتائج التسليم والتحصيل غير متاح بعد.</Notice>}
        {p.result === 'saved' ? (
          <Notice>تم تسجيل نتيجة التوصيل.</Notice>
        ) : p.result === 'disabled' ? (
          <Notice>عملية التسليم غير مفعلة حالياً.</Notice>
        ) : p.result === 'amount-mismatch' ? (
          <Notice error>المبلغ المستلم لا يطابق المبلغ المطلوب. تحقق منه قبل التسليم.</Notice>
        ) : p.result === 'state-changed' ? (
          <Notice error>تغيرت حالة الطلب أو سُجلت نتيجة مختلفة. حدّث المهام وراجع السجل.</Notice>
        ) : p.result === 'payment-pending' ? (
          <Notice error>لم يُعتمد التحويل بعد. تواصل مع الإدارة.</Notice>
        ) : p.result === 'journal-required' ? (
          <Notice error>لم يكتمل القيد المالي للطلب. راجع الإدارة.</Notice>
        ) : p.result ? (
          <Notice error>تعذر تأكيد حفظ العملية. حدّث المهام وراجع السجل قبل المحاولة.</Notice>
        ) : null}
        <nav className="courier-tabs courier-desktop-tabs" aria-label="عرض مهام المندوب">
          {tabs.map(([id, label]) => (
            <Link key={id} href={href(id, 0)} aria-current={view === id ? 'page' : undefined}>
              {label}
            </Link>
          ))}
        </nav>
        <Suspense key={view + ':' + page + ':' + (p.result ?? '')} fallback={<ModuleLoading />}>
          <CourierBody client={client} view={view} page={page} enabled={enabled} />
        </Suspense>
      </main>
      <nav className="admin-mobile-bar courier-bottom-bar" aria-label="التنقل السريع">
        {tabs.map(([id, label]) => (
          <Link key={id} href={href(id, 0)} aria-current={view === id ? 'page' : undefined}>
            <CourierNavIcon id={id} />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}

async function CourierBody({
  client,
  view,
  page,
  enabled,
}: {
  client: Awaited<ReturnType<typeof serverAuth>>;
  view: CourierView;
  page: number;
  enabled: boolean;
}) {
  const href = (v: CourierView, n = 0) => '/courier?view=' + v + '&page=' + n;
  const global = process.env.OVERBACK_COURIER_WORKSPACE_ENABLED === 'true';
  const [data, summary] = await Promise.all([
    (global ? loadCourierWorkspaceQueue(client, view, page) : loadCourierQueue(client, page)).catch(
      () => null,
    ),
    global ? loadCourierWorkspaceSummary(client).catch(() => null) : Promise.resolve(null),
  ]);
  const rows = data ? courierRows(data.rows, view) : [],
    custody = global ? (summary?.custody ?? null) : data ? courierCustody(data.rows) : null;
  return (
    <>
      {' '}
      {(summary || (!global && data)) && (
        <div className="grid grid-cols-2 gap-2">
          <Card>
            <CardHeader>
              <CardDescription className="flex items-center gap-1">
                <Truck className="size-4" aria-hidden="true" />
                {global ? 'قيد التوصيل' : 'مهام الصفحة الحالية'}
              </CardDescription>
              <CardTitle className="text-2xl tabular-nums">
                {summary?.tasks ?? data?.rows.filter((r) => r.status === 'out_for_delivery').length}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardDescription className="flex items-center gap-1">
                <CheckCircle2 className="size-4" aria-hidden="true" />
                {global ? 'تم التسليم' : 'تم التسليم في الصفحة'}
              </CardDescription>
              <CardTitle className="text-2xl tabular-nums">
                {summary?.delivered ?? data?.rows.filter((r) => r.status === 'delivered').length}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>
      )}
      {data && (!global || page > 0 || data.more) && (
        <p className="text-sm">
          الصفحة {page + 1}
          {!global ? ' · النتائج والأعداد لهذه الصفحة فقط.' : ''}
        </p>
      )}
      {global && !summary && <Notice error>تعذر تحميل ملخص المهام والعهدة. يمكنك تحديث البيانات.</Notice>}
      {view === 'cash' && (data || summary) && (
        <Card className="grid gap-2">
          <CardHeader>
            <CardTitle className="text-base">
              {global ? 'إجمالي عهدتك غير المسوّاة' : 'المبالغ غير المسوّاة في هذه الصفحة'}
            </CardTitle>
            <CardDescription>كل عملة مستقلة عن الأخرى.</CardDescription>
          </CardHeader>
          {custody === null ? (
            <Notice error>تعذر حساب الإجمالي من البيانات الحالية.</Notice>
          ) : custody.length ? (
            custody.map((c) => (
              <div key={c.currency} className="courier-amount">
                <bdi>
                  {c.amount} {c.currency}
                </bdi>
              </div>
            ))
          ) : (
            <p>{global ? 'لا توجد مبالغ غير مسوّاة.' : 'لا توجد مبالغ غير مسوّاة في الصفحة.'}</p>
          )}
          <p className="text-sm">لا تجمع العملات معاً. التسوية تتم بواسطة المحاسب فقط.</p>
        </Card>
      )}
      {!data ? (
        <Notice error>تعذر تحميل مهام التوصيل. تحقق من الاتصال واضغط تحديث.</Notice>
      ) : !rows.length ? (
        <Card className="courier-empty">
          <div className="courier-empty-icon" aria-hidden="true">
            <Truck aria-hidden="true" size={28} strokeWidth={1.6} />
          </div>
          <h2>
            {page > 0
              ? 'لا توجد نتائج في هذه الصفحة'
              : view === 'tasks'
                ? 'لا توجد مهام توصيل حالياً'
                : view === 'history'
                  ? 'لا توجد عمليات سابقة'
                  : view === 'cash'
                    ? 'لا توجد مبالغ بانتظار التسوية'
                    : 'لا توجد طلبات مسندة إليك'}
          </h2>
          <p>
            {view === 'tasks'
              ? 'ستظهر طلباتك هنا بعد إسنادها إليك من الإدارة.'
              : 'ستظهر العمليات هنا عند توفرها.'}
          </p>
          {view !== 'all' && (
            <Button asChild variant="ghost">
              <Link href={href('all')}>عرض الكل</Link>
            </Button>
          )}
        </Card>
      ) : (
        rows.map((o) => (
          <Card key={o.order_id} className="courier-order grid gap-3">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base">
                  طلب <bdi>{o.order_id.slice(0, 8)}</bdi>
                </CardTitle>
                <Badge
                  tone={
                    o.status === 'delivered'
                      ? 'success'
                      : o.status === 'delivery_failed'
                        ? 'danger'
                        : o.status === 'out_for_delivery'
                          ? 'warning'
                          : 'neutral'
                  }
                >
                  {orderStatusLabels[o.status]}
                </Badge>
              </div>
              <CardDescription className="flex items-center gap-1">
                <MapPin className="size-4" aria-hidden="true" />
                {o.area_name}
              </CardDescription>
            </CardHeader>
            {o.status === 'out_for_delivery' && (
              <>
                <Card className="gap-2 bg-muted/30">
                  <CardHeader>
                    <CardDescription>عنوان التسليم</CardDescription>
                    <CardTitle className="text-base break-words">{o.recipient}</CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-2">
                    <p className="break-words text-sm">{o.details}</p>
                    <bdi>{o.phone}</bdi>
                    {courierPhone(o.phone) && (
                      <Button asChild variant="outline">
                        <a href={courierPhone(o.phone)!}>
                          <Phone aria-hidden="true" />
                          اتصال بالعميل
                        </a>
                      </Button>
                    )}
                  </CardContent>
                </Card>
                <div className="courier-amount">
                  {o.payment_method === 'cash_on_delivery' ? (
                    <>
                      <small>المبلغ المطلوب عند الاستلام</small>
                      <strong>
                        <bdi>
                          {o.due_at_delivery} {o.currency_code}
                        </bdi>
                      </strong>
                    </>
                  ) : (
                    <strong>مدفوع بالتحويل — لا تستلم مبلغاً إضافياً</strong>
                  )}
                </div>
                {enabled && (
                  <DeliveryForm
                    key={o.order_id + o.currency_code + o.due_at_delivery + o.payment_method}
                    orderId={o.order_id}
                    currency={o.currency_code}
                    due={o.due_at_delivery}
                    prepaid={o.payment_method === 'manual_transfer'}
                  />
                )}
              </>
            )}
            {o.collected_amount !== null && (
              <div className="courier-amount">
                <small>{o.settled_at ? 'تم التسليم للمحاسب' : 'بعهدتك حتى التسوية'}</small>
                <strong>
                  <bdi>
                    {o.collected_amount} {o.currency_code}
                  </bdi>
                </strong>
              </div>
            )}
            {o.outcome_note && <p>{o.outcome_note}</p>}
          </Card>
        ))
      )}
      <PagePagination
        page={page}
        previousHref={page > 0 ? href(view, page - 1) : undefined}
        nextHref={data?.more && page < 10000 ? href(view, page + 1) : undefined}
      />
    </>
  );
}

function CourierNavIcon({ id }: { id: string }) {
  const Icon = id === 'all' ? PanelTop : id === 'tasks' ? Truck : id === 'history' ? History : CreditCard;
  return <Icon aria-hidden="true" size={21} strokeWidth={1.7} />;
}
