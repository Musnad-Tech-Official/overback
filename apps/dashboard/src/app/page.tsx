import {StoreOverview} from '../components/store-overview';
import {AuthMark} from '../components/auth-mark';
import {Notice} from '../components/ui/notice';
import {ThemeSwitch} from '../components/theme-switch';
import {staffApplicationsEnabled,applicationState} from '../lib/staff-applications';
import {PasswordInput} from '../components/ui/password-input';
import {AdminShell} from '../components/admin-shell';
import Link from '../components/ui/pending-link';
import {redirect} from 'next/navigation';
import {Input} from '../components/ui/input';
import {Button} from '../components/ui/button';
import { hasAuthConfig, serverAuth } from '../lib/server-auth';
import { login, logout } from './actions';
import { resolveStaffAccess, staffRoleLabels } from '../lib/staff-access';
export const dynamic = 'force-dynamic';

export default async function Home({searchParams}:{searchParams:Promise<{status?:string|string[];readiness?:string|string[];period?:string|string[]}>}) {
  const {status,readiness,period} = await searchParams;
  if (!hasAuthConfig()) return <main className="login-page"><section className="login-panel"><AuthMark/><h1>تسجيل الدخول</h1><Notice error>إعداد الاتصال غير مكتمل.</Notice></section></main>;
  const client = await serverAuth();
  const access = await resolveStaffAccess(client);
  if(access.kind==='allowed'){
   if(access.role==='courier')redirect('/courier');
   const catalog=['owner','admin'].includes(access.role),inventory=['owner','admin','inventory'].includes(access.role),orders=['owner','admin','sales'].includes(access.role);
   const finance=['owner','admin','accountant'].includes(access.role);
   return <AdminShell title="نظرة عامة" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={catalog} inventory={inventory} orders={orders} payments={finance} active="home">
    <StoreOverview client={client} role={access.role} period={period} readiness={readiness==='1'}/>
   </AdminShell>;
  }
  if(access.kind==='denied'&&staffApplicationsEnabled()){const state=await applicationState(client);if(state&&state!=='active')redirect('/staff-access');}
  const messages:Record<string,string>={unavailable:'تعذر الاتصال بخدمة المصادقة. تحقق من الاتصال وحاول مجدداً.',invalid:'تعذر تسجيل الدخول. تحقق من بيانات الحساب.',denied:'الحساب غير مخول للوصول إلى لوحة الإدارة.','logout-failed':'تعذر تسجيل الخروج. حاول مجدداً.'};
  const message=access.kind==='denied'?'هذا الحساب غير مخول للوصول إلى لوحة الإدارة.':typeof status==='string'&&Object.hasOwn(messages,status)?messages[status]:null;
  return <main className="login-page"><section className="login-panel" aria-labelledby="login-title">
    <header className="login-heading"><AuthMark/><span className="login-brand-name">أوفر باك</span><h1 id="login-title">تسجيل الدخول</h1><p>أدخل بيانات حسابك للوصول إلى لوحة الإدارة.</p></header>
    <div className="flex justify-end"><ThemeSwitch compact/></div>
    {status==='staff-confirmed'&&<Notice>تم تأكيد البريد. سجّل الدخول لاستكمال طلب الانضمام.</Notice>}{message&&<Notice error>{message}</Notice>}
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

