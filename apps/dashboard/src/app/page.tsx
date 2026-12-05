import {PasswordInput} from '../components/ui/password-input';
import {Brand} from '../components/brand';
import {AdminShell} from '../components/admin-shell';
import {Card} from '../components/ui/card';
import {Input} from '../components/ui/input';
import {Button} from '../components/ui/button';
import {ThemeSwitch} from '../components/theme-switch';
import { hasAuthConfig, serverAuth } from '../lib/server-auth';
import { login, logout } from './actions';
import { resolveStaffAccess, staffRoleLabels } from '../lib/staff-access';
export const dynamic = 'force-dynamic';

export default async function Home({searchParams}:{searchParams:Promise<{status?:string|string[]}>}) {
  const {status} = await searchParams;
  if (!hasAuthConfig()) return <main><section><Brand/><ThemeSwitch/><h1>لوحة إدارة أوفر باك</h1><p>إعداد الاتصال غير مكتمل.</p></section></main>;
  const client = await serverAuth();
  const access = await resolveStaffAccess(client);
  if(access.kind==='allowed')return <AdminShell title="نظرة عامة" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role==='owner'||access.role==='admin'} inventory={['owner','admin','inventory'].includes(access.role)} orders={["owner","admin","sales"].includes(access.role)} active="home"><Card><h2 className="mb-2 text-xl font-bold">مرحباً بك في أوفر باك</h2><p>يمكنك الوصول إلى الوحدات المتاحة وفق صلاحيات حسابك.</p>{access.role==='owner'&&<Button asChild className="mt-4"><a href="/staff">إدارة الموظفين وسجل التدقيق</a></Button>}</Card><Card><h2 className="mb-2 text-lg font-bold">وحدات المتجر</h2>{(access.role==='owner'||access.role==='admin')&&<Button asChild className="mb-3"><a href="/catalog">إدارة الكتالوج والتسعير</a></Button>}{['owner','admin','inventory'].includes(access.role)&&<Button asChild className="mb-3"><a href="/inventory">المخزون والمشتريات</a></Button>}<p>الوحدات الأخرى قيد التطوير وستظهر هنا بعد اكتمالها.</p></Card></AdminShell>;
  return <main><section><Brand/><ThemeSwitch/><h1>لوحة إدارة أوفر باك</h1>
    {access.kind==='denied' ? <><p role="alert">هذا الحساب غير مخول للوصول إلى لوحة الإدارة.</p><form action={logout}><Button type="submit">تسجيل الخروج</Button></form></> :
    <form action={login}><label>البريد الإلكتروني<Input type="email" name="email" required maxLength={254} autoComplete="email" dir="ltr"/></label><label>كلمة المرور<PasswordInput  name="password" required maxLength={1024} autoComplete="current-password" dir="ltr"/></label><Button type="submit">تسجيل الدخول</Button></form>}
    {access.kind==='signed-out' && <p><a href="/recover">نسيت كلمة المرور؟</a></p>}
    {status==='invalid'&&<p role="alert">تعذر تسجيل الدخول. تحقق من بيانات الحساب.</p>}
    {status==='denied'&&<p role="alert">الحساب غير مخول للوصول إلى لوحة الإدارة.</p>}
    {status==='logout-failed'&&<p role="alert">تعذر تسجيل الخروج. حاول مجدداً.</p>}
  </section></main>;
}
