import {PagePagination} from '../../components/page-pagination';
import {Checkbox} from '../../components/ui/checkbox';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../components/admin-shell';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from '../../components/ui/card';
import {Badge} from '../../components/ui/badge';
import {PageToolbar} from '../../components/page-toolbar';
import {OperationDialog} from '../../components/operation-dialog';
import {Suspense} from 'react';
import {ModuleLoading} from '../../components/module-loading';
import {ShieldCheck,LogOut,Monitor,Palette,Download} from 'lucide-react';
import {Button} from '../../components/ui/button';
import {ThemeSwitch} from '../../components/theme-switch';
import {InstallDashboard} from '../../components/dashboard-pwa';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../lib/staff-access';
import {logout} from '../actions';
import {PasswordInput} from '../../components/ui/password-input';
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
 const status=params.security,result=statuses.find(s=>s===status) as AccountSecurityResult|undefined;
 return <AdminShell title="حسابي" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} active="account"><PageToolbar title="حسابي" description="إدارة الأمان والمظهر والتطبيق."/><Card><CardHeader><CardTitle>حساب الموظف</CardTitle><CardDescription>تُدار صلاحيات حسابك بواسطة مالك المتجر.</CardDescription></CardHeader><CardContent><Badge variant="secondary">{staffRoleLabels[access.role]}</Badge></CardContent></Card><Card className="grid gap-4"><CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck aria-hidden="true" className="size-5"/>أمان الحساب</CardTitle></CardHeader>{result&&<Notice error={result!=='changed'&&result!=='revoked'}>{accountSecurityMessage(result)}</Notice>}<OperationDialog label="تغيير كلمة المرور"><form action={changeAccountPassword} className="grid gap-3"><input type="hidden" name="userId" value={userId}/><label>كلمة المرور الحالية<PasswordInput compact name="current" autoComplete="current-password" required maxLength={1024}/></label><label>كلمة المرور الجديدة<PasswordInput compact name="next" autoComplete="new-password" required minLength={12} maxLength={72}/></label><label>تأكيد كلمة المرور الجديدة<PasswordInput compact name="repeat" autoComplete="new-password" required minLength={12} maxLength={72}/></label><p className="text-sm">سنحاول إنهاء الجلسات الأخرى بعد تغيير كلمة المرور مع الإبقاء على الجلسة الحالية.</p><SubmitButton>حفظ كلمة المرور الجديدة</SubmitButton></form></OperationDialog><Suspense key={page+':'+(result??'')} fallback={<ModuleLoading/>}><Sessions client={client} userId={userId} page={page}/></Suspense><OperationDialog label="إنهاء الجلسات الأخرى"><form action={revokeAccountSessions} className="grid gap-2"><input type="hidden" name="userId" value={userId}/><label className="operation-check"><Checkbox name="confirmed" value="yes" required/> أؤكد إنهاء جلسات الأجهزة الأخرى.</label><SubmitButton variant="outline">إنهاء الجلسات الأخرى</SubmitButton></form></OperationDialog></Card><Card className="grid gap-3"><CardHeader><CardTitle className="flex items-center gap-2"><Palette className="size-5" aria-hidden="true"/>المظهر</CardTitle></CardHeader><ThemeSwitch/></Card><Card className="grid gap-3"><CardHeader><CardTitle className="flex items-center gap-2"><Download className="size-5" aria-hidden="true"/>التطبيق</CardTitle></CardHeader><InstallDashboard/></Card><form action={logout}><Button variant="outline" type="submit" pendingLabel="جارٍ تسجيل الخروج…"><LogOut aria-hidden="true"/>تسجيل الخروج</Button></form></AdminShell>;
}

async function Sessions({client,userId,page}:{client:Awaited<ReturnType<typeof serverAuth>>;userId:string;page:number}){
 let sessions:Awaited<ReturnType<typeof loadOwnAccountSessions>>|null=null;
 const sessionListEnabled=process.env.OVERBACK_SESSION_LIST_ENABLED==='true';
 if(sessionListEnabled){try{sessions=await loadOwnAccountSessions(client,userId,page)}catch{}}
 return <>{sessionListEnabled&&<section className="grid gap-2 border-t pt-4"><h3 className="font-bold flex items-center gap-2"><Monitor aria-hidden="true" className="size-4"/>جلسات الحساب المسجلة</h3><p className="text-sm">الجلسات المسجلة غير المنتهية صراحةً، وليس الأجهزة المتصلة الآن.</p>{sessions?sessions.rows.map(r=><div key={r.id} className="rounded border p-3"><p>{r.current?'الجلسة الحالية · ':''}{accountSessionPlatform[r.platform]}</p><p className="text-sm">تاريخ الإنشاء: {r.created_at?new Date(r.created_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'}):'غير متاح'}</p><p className="text-sm">آخر تحديث مسجل: {r.updated_at?new Date(r.updated_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'}):'غير متاح'}</p></div>):<Notice error>تعذر تحميل الجلسات.</Notice>}<Button asChild variant="outline" size="sm"><a href={'/account?sessionPage='+page}>تحديث الجلسات</a></Button><PagePagination page={page} previousHref={page>0?'/account?sessionPage='+(page-1):undefined} nextHref={sessions?.more&&page<1000?'/account?sessionPage='+(page+1):undefined}/></section>}</>;
}
