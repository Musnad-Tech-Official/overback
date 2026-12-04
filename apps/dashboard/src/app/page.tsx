import { hasAuthConfig, serverAuth } from '../lib/server-auth';
import { login, logout } from './actions';
export const dynamic = 'force-dynamic';
const roles: Record<string,string> = {owner:'مالك المتجر',admin:'مدير',accountant:'محاسب',inventory:'المخزون',sales:'المبيعات',support:'الدعم',content:'المحتوى',courier:'مندوب التوصيل'};
export default async function Home({searchParams}:{searchParams:Promise<{status?:string|string[]}>}) {
  const {status} = await searchParams;
  if (!hasAuthConfig()) return <main><section><span className="brand">overback</span><h1>لوحة إدارة أوفر باك</h1><p>إعداد الاتصال غير مكتمل.</p></section></main>;
  const client = await serverAuth();
  const {data:{user},error} = await client.auth.getUser();
  let role: string | null = null;
  if (user && !error && !user.is_anonymous) {
    const membership = await client.from('staff_memberships').select('role,active').eq('user_id',user.id).eq('active',true).maybeSingle();
    if (!membership.error && membership.data?.active && Object.hasOwn(roles,membership.data.role)) role=membership.data.role;
  }
  return <main><section><span className="brand">overback</span><h1>لوحة إدارة أوفر باك</h1>
    {role ? <><p>أهلاً بك. دورك: {roles[role]}</p><p>وحدات الإدارة قيد التنفيذ، ولا تتوفر عمليات إدارية بعد.</p><form action={logout}><button>تسجيل الخروج</button></form></> :
    user ? <><p role="alert">هذا الحساب غير مخول للوصول إلى لوحة الإدارة.</p><form action={logout}><button>تسجيل الخروج</button></form></> :
    <form action={login}><label>البريد الإلكتروني<input type="email" name="email" required maxLength={254} autoComplete="email" dir="ltr"/></label><label>كلمة المرور<input type="password" name="password" required maxLength={1024} autoComplete="current-password" dir="ltr"/></label><button>تسجيل الدخول</button></form>}
    {!user && <p><a href="/recover">نسيت كلمة المرور؟</a></p>}
    {status==='invalid'&&<p role="alert">تعذر تسجيل الدخول. تحقق من بيانات الحساب.</p>}
    {status==='denied'&&<p role="alert">الحساب غير مخول للوصول إلى لوحة الإدارة.</p>}
    {status==='logout-failed'&&<p role="alert">تعذر تسجيل الخروج. حاول مجدداً.</p>}
  </section></main>;
}
