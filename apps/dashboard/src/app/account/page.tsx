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
import {accountSecurityMessage,type AccountSecurityResult} from '@overback/api';
import {changeAccountPassword,revokeAccountSessions} from './actions';
export const dynamic='force-dynamic';
const statuses=['invalid','identity-changed','current-password-invalid','same-password','weak-password','reauthentication-required','update-failed','changed','changed-revoke-failed','revoked','revoke-failed'] as const;
export default async function AccountPage({searchParams}:{searchParams:Promise<{security?:string}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed')redirect('/');
 if(access.role==='courier')redirect('/courier');
 const {data,error}=await client.auth.getUser();if(error||!data.user)redirect('/');const userId=data.user.id;
 const status=(await searchParams).security,result=statuses.find(s=>s===status) as AccountSecurityResult|undefined;
 return <AdminShell title="حسابي" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} active="account"><Card className="grid gap-3"><h2 className="font-bold">حساب الموظف</h2><p>الدور الحالي: {staffRoleLabels[access.role]}</p><p className="text-sm">تُدار صلاحيات حسابك بواسطة مالك المتجر.</p></Card><Card className="grid gap-4"><h2 className="font-bold">أمان الحساب</h2>{result&&<Notice error={result!=='changed'&&result!=='revoked'}>{accountSecurityMessage(result)}</Notice>}<form action={changeAccountPassword} className="grid gap-3"><input type="hidden" name="userId" value={userId}/><label>كلمة المرور الحالية<Input name="current" type="password" autoComplete="current-password" required maxLength={1024}/></label><label>كلمة المرور الجديدة<Input name="next" type="password" autoComplete="new-password" required minLength={12} maxLength={72}/></label><label>تأكيد كلمة المرور الجديدة<Input name="repeat" type="password" autoComplete="new-password" required minLength={12} maxLength={72}/></label><p className="text-sm">سنحاول إنهاء الجلسات الأخرى بعد تغيير كلمة المرور مع الإبقاء على الجلسة الحالية.</p><SubmitButton>حفظ كلمة المرور الجديدة</SubmitButton></form><form action={revokeAccountSessions} className="grid gap-2 border-t pt-4"><input type="hidden" name="userId" value={userId}/><label className="operation-check"><input type="checkbox" name="confirmed" value="yes" required/> أؤكد إنهاء جلسات الأجهزة الأخرى.</label><SubmitButton variant="outline">إنهاء الجلسات الأخرى</SubmitButton></form></Card><Card className="grid gap-3"><h2 className="font-bold">المظهر</h2><ThemeSwitch/></Card><Card className="grid gap-3"><h2 className="font-bold">التطبيق</h2><InstallDashboard/></Card><form action={logout}><Button variant="outline" type="submit" pendingLabel="جارٍ تسجيل الخروج…">تسجيل الخروج</Button></form></AdminShell>;
}
