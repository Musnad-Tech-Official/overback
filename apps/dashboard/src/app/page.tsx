import {AuthMark} from '../components/auth-mark';
import {staffApplicationsEnabled,applicationState} from '../lib/staff-applications';
import {Suspense} from 'react';
import {LaunchReadiness} from '../components/launch-readiness';
import type {SupabaseClient} from '@supabase/supabase-js';
import {PasswordInput} from '../components/ui/password-input';
import {AdminShell} from '../components/admin-shell';
import {Card,CardHeader,CardTitle,CardDescription} from '../components/ui/card';
import Link from '../components/ui/pending-link';
import {redirect} from 'next/navigation';
import {Input} from '../components/ui/input';
import {Button} from '../components/ui/button';
import { hasAuthConfig, serverAuth } from '../lib/server-auth';
import { login, logout } from './actions';
import { resolveStaffAccess, staffRoleLabels } from '../lib/staff-access';
export const dynamic = 'force-dynamic';

export default async function Home({searchParams}:{searchParams:Promise<{status?:string|string[];readiness?:string|string[]}>}) {
  const {status,readiness} = await searchParams;
  if (!hasAuthConfig()) return <main className="login-page"><section className="login-panel"><AuthMark/><h1>تسجيل الدخول</h1><p className="login-alert" role="alert">إعداد الاتصال غير مكتمل.</p></section></main>;
  const client = await serverAuth();
  const access = await resolveStaffAccess(client);
  if(access.kind==='allowed'){
   if(access.role==='courier')redirect('/courier');
   const catalog=['owner','admin'].includes(access.role),inventory=['owner','admin','inventory'].includes(access.role),orders=['owner','admin','sales'].includes(access.role);
   const metrics=[...(catalog?[{label:'المنتجات',table:'catalog_products',href:'/catalog?section=products'},{label:'التصنيفات',table:'catalog_categories',href:'/catalog?section=categories'}]:[]),...(inventory?[{label:'أصناف المخزون',table:'inventory_balances',href:'/inventory?tab=balances'},{label:'الموردون',table:'inventory_suppliers',href:'/inventory?tab=suppliers'}]:[]),...(orders?[{label:'الطلبات',table:'customer_orders',href:'/orders'}]:[])];

   const finance=['owner','admin','accountant'].includes(access.role);
   const links=[...(finance?[{label:'مراجعة التحويلات',description:'الإيصالات وحالة المدفوعات',href:'/payments?tab=review'},{label:'إدارة وسائل الدفع',description:'البنوك والمحافظ والربط المالي',href:'/payments'}]:[]),...((catalog||access.role==='support'&&process.env.OVERBACK_SPECIALIST_ROLES_ENABLED==='true')&&process.env.OVERBACK_SUPPORT_ENABLED==='true'?[{label:'خدمة العملاء',description:'متابعة استفسارات العملاء',href:'/support'}]:[]),...(['owner','admin','accountant'].includes(access.role)&&process.env.OVERBACK_REPORTS_ENABLED==='true'?[{label:'التقارير التشغيلية',description:'الطلبات بحسب الفترة والحالة والعملة',href:'/reports'}]:[]),...(access.role==='content'&&process.env.OVERBACK_SPECIALIST_ROLES_ENABLED==='true'?[{label:'إدارة شرائح الرئيسية',description:'نشر محتوى المتجر وإدارة الشرائح',href:'/content'}]:[]),...(catalog?[{label:'إضافة منتج',description:'إدارة المنتجات والصور والمتغيرات والأسعار',href:'/catalog?section=products&new=1'}]:[]),...(inventory?[{label:'استلام مشتريات',description:'إضافة دفعة مخزون من مورد',href:'/inventory?tab=receipts&new=1'}]:[]),...(orders?[{label:'مراجعة الطلبات',description:'تأكيد الطلبات ومتابعة الحالات',href:'/orders?status=pending_confirmation'}]:[]),...(access.role==='owner'?[{label:'إدارة الموظفين',description:'الأدوار والصلاحيات وسجل التدقيق',href:'/staff'}]:[]),...(access.role==='owner'&&process.env.OVERBACK_ACCOUNT_DELETION_REQUESTS_ENABLED==='true'?[{label:'طلبات حذف الحسابات',description:'مراجعة طلبات الخصوصية والالتزامات المرتبطة',href:'/account-requests'}]:[])];
   return <AdminShell title="نظرة عامة" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={catalog} inventory={inventory} orders={orders} payments={finance} active="home">
    <div className="admin-overview-intro"><div><span className="admin-overview-kicker">مساحة العمل · {staffRoleLabels[access.role]}</span><h2 className="text-2xl font-bold">ملخص المتجر</h2><p className="text-sm">ابدأ من المهام التي تحتاج إجراءً، ثم راجع بقية مؤشرات المتجر.</p></div>{catalog&&<Button asChild><Link href="/catalog?section=products&new=1">+ إضافة منتج</Link></Button>}</div>
    {!!metrics.length&&<Suspense fallback={<MetricPlaceholder count={metrics.length} label="جارٍ تحميل الإحصائيات"/>}><OverviewMetrics client={client} metrics={metrics}/></Suspense>}
    <div className="grid gap-4 lg:grid-cols-2"><Card><CardHeader><CardTitle>المهام والإجراءات السريعة</CardTitle><CardDescription>انتقل مباشرة إلى مهامك اليومية.</CardDescription></CardHeader>{links.length?links.map(item=><Link key={item.href} href={item.href} className="admin-quick-link"><span><strong>{item.label}</strong><span className="block text-sm text-[var(--muted)]">{item.description}</span></span><span aria-hidden="true">←</span></Link>):<p>لا توجد إجراءات إضافية متاحة لدورك.</p>}</Card>{orders&&<Suspense fallback={<MetricPlaceholder count={1} label="جارٍ تحميل الطلبات المعلقة"/>}><PendingOrders client={client}/></Suspense>}</div>
    {(['owner','admin','accountant'].includes(access.role))&&<Card className="grid gap-3" id="launch-readiness"><div className="flex flex-wrap items-center justify-between gap-3"><div><CardTitle>جاهزية التشغيل والإعدادات</CardTitle><CardDescription>راجع متطلبات بدء المحاسبة عند الحاجة، دون تأخير تحميل ملخص المتجر.</CardDescription></div><Button asChild variant="outline"><Link href={readiness==='1'?'/#launch-readiness':'/?readiness=1#launch-readiness'} scroll={false} aria-expanded={readiness==='1'}>{readiness==='1'?'إخفاء تفاصيل الجاهزية':'عرض تفاصيل الجاهزية'}</Link></Button></div>{readiness==='1'&&<Suspense fallback={<div role="status" className="flex items-center gap-2 text-sm"><span className="ui-spinner" aria-hidden="true"/>جارٍ التحقق من جاهزية التشغيل…</div>}><LaunchReadiness client={client}/></Suspense>}</Card>}
   </AdminShell>;
  }
  if(access.kind==='denied'&&staffApplicationsEnabled()){const state=await applicationState(client);if(state&&state!=='active')redirect('/staff-access');}
  const messages:Record<string,string>={unavailable:'تعذر الاتصال بخدمة المصادقة. تحقق من الاتصال وحاول مجدداً.',invalid:'تعذر تسجيل الدخول. تحقق من بيانات الحساب.',denied:'الحساب غير مخول للوصول إلى لوحة الإدارة.','logout-failed':'تعذر تسجيل الخروج. حاول مجدداً.'};
  const message=access.kind==='denied'?'هذا الحساب غير مخول للوصول إلى لوحة الإدارة.':typeof status==='string'&&Object.hasOwn(messages,status)?messages[status]:null;
  return <main className="login-page"><section className="login-panel" aria-labelledby="login-title">
    <header className="login-heading"><AuthMark/><span className="login-brand-name">أوفر باك</span><h1 id="login-title">تسجيل الدخول</h1><p>أدخل بيانات حسابك للوصول إلى لوحة الإدارة.</p></header>
    {status==='staff-confirmed'&&<p role="status">تم تأكيد البريد. سجّل الدخول لاستكمال طلب الانضمام.</p>}{message&&<p role="alert" className="login-alert">{message}</p>}
    {access.kind==='denied'?<form action={logout} className="login-form"><Button type="submit" pendingLabel="جارٍ تسجيل الخروج…">تسجيل الخروج</Button></form>:<>
    <form action={login} className="login-form">
      <div className="login-field"><label htmlFor="login-email">البريد الإلكتروني</label><Input id="login-email" type="email" name="email" required maxLength={254} autoComplete="email" autoCapitalize="none" spellCheck={false} dir="ltr" placeholder="name@example.com"/></div>
      <div className="login-field"><label htmlFor="login-password">كلمة المرور</label><PasswordInput id="login-password" compact name="password" required maxLength={1024} autoComplete="current-password" dir="ltr" placeholder="••••••••"/></div>
      <div className="login-recovery"><Link href="/recover" prefetch={false} className="auth-recover-link">نسيت كلمة المرور؟</Link></div>
      <Button type="submit" className="login-submit" pendingLabel="جارٍ تسجيل الدخول…">تسجيل الدخول</Button>
    </form>{staffApplicationsEnabled()&&<p className="text-center text-sm"><Link href="/staff-register" className="auth-recover-link staff-register-link">إنشاء حساب موظف</Link></p>}
    </>}
  </section></main>;
}

type Metric={label:string;table:string;href:string};
function MetricPlaceholder({count,label}:{count:number;label:string}){
 return <div role="status" aria-label={label} aria-busy="true" className="grid gap-2"><p className="flex items-center gap-2 text-sm"><span aria-hidden="true" className="ui-spinner"/>{label}…</p><div aria-hidden="true" className={count===1?'grid':'admin-metrics'}>{Array.from({length:count},(_,i)=><div key={i} className="h-24 rounded-xl bg-[var(--border)] motion-safe:animate-pulse"/>)}</div></div>;
}
async function OverviewMetrics({client,metrics}:{client:SupabaseClient;metrics:Metric[]}){
 const values=await Promise.all(metrics.map(async item=>{try{const {count,error}=await client.from(item.table).select('*',{count:'exact',head:true});return {...item,count:error?null:count}}catch{return {...item,count:null}}}));
 return <>{!!values.length&&<div className="admin-metrics">{values.map((m,i)=><Link key={m.table} href={m.href} className="admin-metric"><div className="flex justify-between items-center gap-1"><span className="admin-metric-label">{m.label}</span><span className="admin-metric-icon" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={['M3 6h18v14H3z M3 10h18 M9 6v14','M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z','M12 3 3 8v9l9 5 9-5V8z M3 8l9 5 9-5 M12 13v9','M3 7h18v14H3z M8 7V3h8v4','M6 3h12v18l-6-3-6 3z M9 9h6'][i%5]}/></svg></span></div><strong className="admin-metric-value">{m.count===null?'—':new Intl.NumberFormat('ar-YE').format(m.count)}</strong><span className="text-xs text-[var(--brand)]">{m.count===null?'تعذر تحميل العدد · التفاصيل':'التفاصيل ←'}</span></Link>)}</div>}</>;
}
async function PendingOrders({client}:{client:SupabaseClient}){
 const pending=await Promise.resolve(client.from('customer_orders').select('*',{count:'exact',head:true}).eq('status','pending_confirmation')).catch(()=>null);
 return <Card><CardHeader><CardTitle>الطلبات بانتظار التأكيد</CardTitle><CardDescription>طلبات تحتاج إلى مراجعة الإدارة.</CardDescription></CardHeader><strong className="text-4xl tabular-nums">{pending?.error||pending?.count==null?'—':new Intl.NumberFormat('ar-YE').format(pending.count)}</strong><Button asChild variant="outline"><Link href="/orders?status=pending_confirmation">فتح الطلبات</Link></Button></Card>;
}
