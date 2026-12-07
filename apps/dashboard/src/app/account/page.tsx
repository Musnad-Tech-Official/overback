import {redirect} from 'next/navigation';
import {AdminShell} from '../../components/admin-shell';
import {Card} from '../../components/ui/card';
import {Button} from '../../components/ui/button';
import {ThemeSwitch} from '../../components/theme-switch';
import {InstallDashboard} from '../../components/dashboard-pwa';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../lib/staff-access';
import {logout} from '../actions';
export const dynamic='force-dynamic';
export default async function AccountPage(){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed')redirect('/');
 if(access.role==='courier')redirect('/courier');
 return <AdminShell title="حسابي" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} active="account"><Card className="grid gap-3"><h2 className="font-bold">حساب الموظف</h2><p>الدور الحالي: {staffRoleLabels[access.role]}</p><p className="text-sm">تُدار صلاحيات حسابك بواسطة مالك المتجر.</p></Card><Card className="grid gap-3"><h2 className="font-bold">المظهر</h2><ThemeSwitch/></Card><Card className="grid gap-3"><h2 className="font-bold">التطبيق</h2><InstallDashboard/></Card><form action={logout}><Button variant="outline" type="submit" pendingLabel="جارٍ تسجيل الخروج…">تسجيل الخروج</Button></form></AdminShell>;
}
