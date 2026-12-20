import Form from 'next/form';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from '../../components/ui/pending-link';
import { AdminShell } from '../../components/admin-shell';
import { ModuleLoading } from '../../components/module-loading';
import { Card, CardHeader, CardTitle, CardDescription } from '../../components/ui/card';
import { PageToolbar } from '../../components/page-toolbar';
import { CalendarDays } from 'lucide-react';
import { Input } from '../../components/ui/input';
import { Button } from '../../components/ui/button';
import { Notice } from '../../components/ui/notice';
import { serverAuth, hasAuthConfig } from '../../lib/server-auth';
import { resolveStaffAccess } from '../../lib/staff-access';
export const dynamic = 'force-dynamic';
import { adenReportDate as localDate, validReportRange, reportPresets } from '../../lib/report-export';
import { ReportBody } from './order-report';
import { FinanceBody } from './finance-report';
export default async function Reports({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[]; to?: string | string[] }>;
}) {
  if (!hasAuthConfig() || process.env.OVERBACK_REPORTS_ENABLED !== 'true') redirect('/');
  const client = await serverAuth(),
    access = await resolveStaffAccess(client);
  if (access.kind !== 'allowed' || !['owner', 'admin', 'accountant'].includes(access.role)) redirect('/');
  const p = await searchParams,
    now = Date.now(),
    today = localDate(0, now),
    from = Array.isArray(p.from) ? '' : (p.from ?? localDate(-6, now)),
    to = Array.isArray(p.to) ? '' : (p.to ?? today);
  const valid = validReportRange(from, to, today, 'finance');
  const orders = validReportRange(from, to, today);
  return (
    <AdminShell title="التقارير التشغيلية" role={access.role} active="home">
      <PageToolbar title="التقارير" description="تقارير الطلبات والقيود المالية بحسب الفترة.">
        {access.role==='owner'&&<Button asChild size="sm"><Link href="/reports/expenses">مصروفات التشغيل</Link></Button>}
        <Button asChild variant="outline" size="sm">
          <Link href="/payments/trial-balance">ميزان المراجعة</Link>
        </Button>
      </PageToolbar>
      <Card className="grid gap-3">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarDays className="size-5" aria-hidden="true" />
            فترة التقرير
          </CardTitle>
          <CardDescription>بحسب توقيت عدن، من بداية اليوم الأول حتى نهاية اليوم الأخير.</CardDescription>
        </CardHeader>
        <nav aria-label="فترات التقرير السريعة" className="flex flex-wrap gap-2">
          {reportPresets(now).map((r) => (
            <Button key={r.key} asChild variant={from === r.from && to === r.to ? 'default' : 'outline'}>
              <Link
                aria-current={from === r.from && to === r.to ? 'date' : undefined}
                href={'/reports?from=' + r.from + '&to=' + r.to}
              >
                {r.label}
              </Link>
            </Button>
          ))}
        </nav>
        <Form
          key={from + ':' + to}
          action="/reports"
          prefetch={false}
          className="grid gap-3 sm:grid-cols-3 sm:items-end"
        >
          <label>
            من
            <Input
              type="date"
              dir="ltr"
              min="2000-01-01"
              name="from"
              defaultValue={from}
              max={today}
              required
            />
          </label>
          <label>
            إلى
            <Input type="date" dir="ltr" min="2000-01-01" name="to" defaultValue={to} max={today} required />
          </label>
          <Button type="submit">عرض التقرير</Button>
        </Form>
        <p className="text-sm text-muted-foreground">حتى 90 يومًا للطلبات و366 يومًا للقيود المالية.</p>
      </Card>
      {!valid ? (
        <Notice error>اختر فترة صحيحة لا تتجاوز 366 يومًا وتنتهي اليوم أو قبله.</Notice>
      ) : (
        <>
          <p className="text-sm font-medium">
            الفترة المعروضة من <bdi>{from}</bdi> إلى <bdi>{to}</bdi>
          </p>
          <Suspense key={'finance:' + from + ':' + to} fallback={<ModuleLoading />}>
            <FinanceBody client={client} from={from} to={to} />
          </Suspense>
          {!orders ? (
            <Notice>يظهر التقرير المالي فقط. اختر 90 يومًا أو أقل لعرض الطلبات.</Notice>
          ) : (
            <Suspense key={from + ':' + to} fallback={<ModuleLoading />}>
              <ReportBody client={client} from={from} to={to} />
            </Suspense>
          )}
        </>
      )}
    </AdminShell>
  );
}
