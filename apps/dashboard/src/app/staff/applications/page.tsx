import {PageToolbar} from '../../../components/page-toolbar';
import {PagePagination} from '../../../components/page-pagination';
import {EmptyState} from '../../../components/ui/empty-state';
import {Checkbox} from '../../../components/ui/checkbox';
import {redirect} from 'next/navigation';
import Link from '../../../components/ui/pending-link';
import {AdminShell} from '../../../components/admin-shell';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from '../../../components/ui/card';
import {Badge} from '../../../components/ui/badge';
import {OperationDialog} from '../../../components/operation-dialog';
import {Suspense} from 'react';
import {ModuleLoading} from '../../../components/module-loading';
import {Button} from '../../../components/ui/button';
import {Input} from '../../../components/ui/input';
import {Select} from '../../../components/ui/select';
import {SubmitButton} from '../../../components/ui/submit-button';
import {Notice} from '../../../components/ui/notice';
import {hasAuthConfig,serverAuth} from '../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../lib/staff-access';
import {manageableStaffRoles} from '../../../lib/staff-management';
import {staffApplicationsEnabled,pendingApplications} from '../../../lib/staff-applications';
import {decideApplication} from './actions';
export const dynamic='force-dynamic';
export default async function StaffApplications({searchParams}:{searchParams:Promise<{page?:string;result?:string}>}){
 if(!hasAuthConfig()||!staffApplicationsEnabled())redirect('/staff');
 const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||access.role!=='owner')redirect('/');
 const p=await searchParams,page=/^\d{1,4}$/.test(p.page??'')?Math.min(Number(p.page),1000):0;
 return <AdminShell title="طلبات الانضمام" roleLabel={staffRoleLabels.owner} owner active="staff">
 <PageToolbar title="طلبات الانضمام"><Button asChild size="sm" variant="outline"><Link href="/staff">إدارة الموظفين</Link></Button></PageToolbar><Notice>راجع هوية الموظف قبل تحديد الدور. لا يمكن لأي متقدم منح نفسه صلاحيات.</Notice>
 {p.result==='saved'?<Notice>تم تسجيل القرار.</Notice>:p.result?<Notice error>تعذر حفظ القرار.</Notice>:null}
 <Suspense key={page+':'+(p.result??'')} fallback={<ModuleLoading/>}><ApplicationList client={client} page={page}/></Suspense></AdminShell>;
}
async function ApplicationList({client,page}:{client:Awaited<ReturnType<typeof serverAuth>>;page:number}){
 const data=await pendingApplications(client,page).catch(()=>null);
 return <>{!data?<Notice error>تعذر تحميل الطلبات.</Notice>:data.rows.length===0?<EmptyState title="لا توجد طلبات معلقة." description="تظهر طلبات الموظفين الجديدة هنا للمراجعة."/>:data.rows.map(r=><Card key={r.user_id} className="staff-application-card grid gap-3"><CardHeader><div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="text-base break-words">{r.full_name}</CardTitle><Badge tone="warning">بانتظار المراجعة</Badge></div><CardDescription><bdi>{r.email}</bdi></CardDescription></CardHeader><CardContent><p className="text-sm"><bdi>{r.phone}</bdi></p></CardContent><OperationDialog label="مراجعة طلب الانضمام"><form action={decideApplication} className="grid gap-3"><p className="font-medium">{r.full_name}</p><input type="hidden" name="target" value={r.user_id}/><label>الدور عند القبول<Select name="role" defaultValue="support">{manageableStaffRoles.map(role=><option key={role} value={role}>{staffRoleLabels[role]}</option>)}</Select></label><label>سبب القرار<Input name="note" required minLength={3} maxLength={500}/></label><label className="staff-application-confirm"><Checkbox required name="confirmed" value="yes"/><span>راجعت هوية المتقدم والقرار.</span></label><div className="staff-application-actions"><SubmitButton name="decision" value="approve" pendingLabel="جارٍ الاعتماد…">قبول وتعيين الدور</SubmitButton><SubmitButton name="decision" value="reject" variant="danger" pendingLabel="جارٍ الرفض…">رفض الطلب</SubmitButton></div></form></OperationDialog></Card>)}
 <PagePagination page={page} previousHref={page>0?'/staff/applications?page='+(page-1):undefined} nextHref={data?.more&&page<1000?'/staff/applications?page='+(page+1):undefined}/></>;
}
