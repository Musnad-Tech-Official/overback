import {PagePagination} from '../../components/page-pagination';
import {Checkbox} from '../../components/ui/checkbox';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../components/admin-shell';
import {Card} from '../../components/ui/card';
import {Button} from '../../components/ui/button';
import {ThemeSwitch} from '../../components/theme-switch';
import {InstallDashboard} from '../../components/dashboard-pwa';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../lib/staff-access';
import {logout} from '../actions';
import {Input} from '../../components/ui/input';
import {SubmitButton} from '../../components/ui/submit-button';
import {Notice} from '../../components/ui/notice';
import {accountSecurityMessage,loadOwnAccountSessions,accountSessionPlatform,type AccountSecurityResult} from '@overback/api';
import {changeAccountPassword,revokeAccountSessions} from './actions';
export const dynamic='force-dynamic';
const statuses=['invalid','identity-changed','current-password-invalid','same-password','weak-password','reauthentication-required','update-failed','changed','changed-revoke-failed','revoked','revoke-failed'] as const;
export default async function AccountPage({searchParams}:{searchParams:Promise<{security?:string;sessionPage?:string}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed')redirect('/');
 if(access.role==='courier')redirect('/courier');
 // resolveStaffAccess has already verified this user and active membership for this request.
 const userId=access.userId;
 const params=await searchParams;
 const rawPage=params.sessionPage??'0',page=/^(0|[1-9][0-9]{0,3})$/.test(rawPage)&&Number(rawPage)<=1000?Number(rawPage):0;
 let sessions:Awaited<ReturnType<typeof loadOwnAccountSessions>>|null=null;
 const sessionListEnabled=process.env.OVERBACK_SESSION_LIST_ENABLED==='true';
 if(sessionListEnabled){try{sessions=await loadOwnAccountSessions(client,userId,page)}catch{}}
 const status=params.security,result=statuses.find(s=>s===status) as AccountSecurityResult|undefined;
 return <AdminShell title="حسابي" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} active="account"><Card className="grid gap-3"><h2 className="font-bold">حساب الموظف</h2><p>الدور الحالي: {staffRoleLabels[access.role]}</p><p className="text-sm">تُدار صلاحيات حسابك بواسطة مالك المتجر.</p></Card><Card className="grid gap-4"><h2 className="font-bold">أمان الحساب</h2>{result&&<Notice error={result!=='changed'&&result!=='revoked'}>{accountSecurityMessage(result)}</Notice>}<form action={changeAccountPassword} className="grid gap-3"><input type="hidden" name="userId" value={userId}/><label>كلمة المرور الحالية<Input name="current" type="password" autoComplete="current-password" required maxLength={1024}/></label><label>كلمة المرور الجديدة<Input name="next" type="password" autoComplete="new-password" required minLength={12} maxLength={72}/></label><label>تأكيد كلمة المرور الجديدة<Input name="repeat" type="password" autoComplete="new-password" required minLength={12} maxLength={72}/></label><p className="text-sm">سنحاول إنهاء الجلسات الأخرى بعد تغيير كلمة المرور مع الإبقاء على الجلسة الحالية.</p><SubmitButton>حفظ كلمة المرور الجديدة</SubmitButton></form>{sessionListEnabled&&<section className="grid gap-2 border-t pt-4"><h3 className="font-bold">جلسات الحساب المسجلة</h3><p className="text-sm">الجلسات المسجلة غير المنتهية صراحةً، وليس الأجهزة المتصلة الآن.</p>{sessions?sessions.rows.map(r=><div key={r.id} className="rounded border p-3"><p>{r.current?'الجلسة الحالية · ':''}{accountSessionPlatform[r.platform]}</p><p className="text-sm">تاريخ الإنشاء: {r.created_at?new Date(r.created_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'}):'غير متاح'}</p><p className="text-sm">آخر تحديث مسجل: {r.updated_at?new Date(r.updated_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'}):'غير متاح'}</p></div>):<Notice error>تعذر تحميل الجلسات.</Notice>}<Button asChild variant="outline" size="sm"><a href={'/account?sessionPage='+page}>تحديث الجلسات</a></Button><PagePagination page={page} previousHref={page>0?'/account?sessionPage='+(page-1):undefined} nextHref={sessions?.more&&page<1000?'/account?sessionPage='+(page+1):undefined}/></section>}<form action={revokeAccountSessions} className="grid gap-2 border-t pt-4"><input type="hidden" name="userId" value={userId}/><label className="operation-check"><Checkbox name="confirmed" value="yes" required/> أؤكد إنهاء جلسات الأجهزة الأخرى.</label><SubmitButton variant="outline">إنهاء الجلسات الأخرى</SubmitButton></form></Card><Card className="grid gap-3"><h2 className="font-bold">المظهر</h2><ThemeSwitch/></Card><Card className="grid gap-3"><h2 className="font-bold">التطبيق</h2><InstallDashboard/></Card><form action={logout}><Button variant="outline" type="submit" pendingLabel="جارٍ تسجيل الخروج…">تسجيل الخروج</Button></form></AdminShell>;
}
