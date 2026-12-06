import {PasswordInput} from '../components/ui/password-input';
import {Brand} from '../components/brand';
import {AdminShell} from '../components/admin-shell';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from '../components/ui/card';
import Link from 'next/link';
import {Input} from '../components/ui/input';
import {Button} from '../components/ui/button';
import {ThemeSwitch} from '../components/theme-switch';
import { hasAuthConfig, serverAuth } from '../lib/server-auth';
import { login, logout } from './actions';
import { resolveStaffAccess, staffRoleLabels } from '../lib/staff-access';
export const dynamic = 'force-dynamic';

export default async function Home({searchParams}:{searchParams:Promise<{status?:string|string[]}>}) {
  const {status} = await searchParams;
  if (!hasAuthConfig()) return <main className="auth-page"><section><Brand/><ThemeSwitch/><h1>لوحة إدارة أوفر باك</h1><p>إعداد الاتصال غير مكتمل.</p></section></main>;
  const client = await serverAuth();
  const access = await resolveStaffAccess(client);
  if(access.kind==='allowed'){
   const catalog=['owner','admin'].includes(access.role),inventory=['owner','admin','inventory'].includes(access.role),orders=['owner','admin','sales'].includes(access.role);
   const metrics=[...(catalog?[{label:'المنتجات',table:'catalog_products',href:'/catalog?section=products'},{label:'التصنيفات',table:'catalog_categories',href:'/catalog?section=categories'}]:[]),...(inventory?[{label:'أصناف المخزون',table:'inventory_balances',href:'/inventory?tab=balances'},{label:'الموردون',table:'inventory_suppliers',href:'/inventory?tab=suppliers'}]:[]),...(orders?[{label:'الطلبات',table:'customer_orders',href:'/orders'}]:[])];
   const values=await Promise.all(metrics.map(async item=>{const {count,error}=await client.from(item.table).select('*',{count:'exact',head:true});return {...item,count:error?null:count}}));
   const pending=orders?await client.from('customer_orders').select('*',{count:'exact',head:true}).eq('status','pending_confirmation'):null;
   const links=[...(catalog?[{label:'إضافة منتج',description:'إدارة المنتجات والصور والمتغيرات والأسعار',href:'/catalog?section=products&new=1'}]:[]),...(inventory?[{label:'استلام مشتريات',description:'إضافة دفعة مخزون من مورد',href:'/inventory?tab=receipts&new=1'}]:[]),...(orders?[{label:'مراجعة الطلبات',description:'تأكيد الطلبات ومتابعة الحالات',href:'/orders?status=pending_confirmation'}]:[]),...(access.role==='owner'?[{label:'إدارة الموظفين',description:'الأدوار والصلاحيات وسجل التدقيق',href:'/staff'}]:[])];
   return <AdminShell title="نظرة عامة" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={catalog} inventory={inventory} orders={orders} active="home">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-2xl font-bold">مرحباً بك في أوفر باك</h2><p className="text-sm">ملخص عمليات المتجر وفق صلاحياتك.</p></div>{catalog&&<Button asChild><Link href="/catalog?section=products&new=1">+ إضافة منتج</Link></Button>}</div>
    {!!values.length&&<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{values.map(m=><Card key={m.table}><CardHeader><CardDescription>{m.label}</CardDescription><CardTitle className="text-3xl tabular-nums">{m.count===null?'—':new Intl.NumberFormat('ar-YE').format(m.count)}</CardTitle></CardHeader><CardContent><Link className="text-sm font-bold text-[var(--brand)]" href={m.href}>عرض التفاصيل ←</Link></CardContent></Card>)}</div>}
    <div className="grid gap-4 lg:grid-cols-2"><Card><CardHeader><CardTitle>إجراءات سريعة</CardTitle><CardDescription>انتقل مباشرة إلى العمليات المتاحة.</CardDescription></CardHeader>{links.length?links.map(item=><Link key={item.href} href={item.href} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] p-3 hover:bg-[var(--bg)]"><span><strong>{item.label}</strong><span className="block text-sm text-[var(--muted)]">{item.description}</span></span><span aria-hidden="true">←</span></Link>):<p>لا توجد إجراءات إضافية متاحة لدورك.</p>}</Card>{orders&&<Card><CardHeader><CardTitle>الطلبات بانتظار التأكيد</CardTitle><CardDescription>طلبات تحتاج إلى مراجعة الإدارة.</CardDescription></CardHeader><strong className="text-4xl tabular-nums">{pending?.error||pending?.count==null?'—':new Intl.NumberFormat('ar-YE').format(pending.count)}</strong><Button asChild variant="outline"><Link href="/orders?status=pending_confirmation">فتح الطلبات</Link></Button></Card>}</div>
   </AdminShell>;
  }
  return <main className="auth-page"><section><Brand/><ThemeSwitch/><h1>لوحة إدارة أوفر باك</h1>
    {access.kind==='denied' ? <><p role="alert">هذا الحساب غير مخول للوصول إلى لوحة الإدارة.</p><form action={logout}><Button type="submit">تسجيل الخروج</Button></form></> :
    <form action={login}><label>البريد الإلكتروني<Input type="email" name="email" required maxLength={254} autoComplete="email" dir="ltr"/></label><label>كلمة المرور<PasswordInput  name="password" required maxLength={1024} autoComplete="current-password" dir="ltr"/></label><Button type="submit">تسجيل الدخول</Button></form>}
    {access.kind==='signed-out' && <p><a href="/recover">نسيت كلمة المرور؟</a></p>}
    {status==='invalid'&&<p role="alert">تعذر تسجيل الدخول. تحقق من بيانات الحساب.</p>}
    {status==='denied'&&<p role="alert">الحساب غير مخول للوصول إلى لوحة الإدارة.</p>}
    {status==='logout-failed'&&<p role="alert">تعذر تسجيل الخروج. حاول مجدداً.</p>}
  </section></main>;
}
