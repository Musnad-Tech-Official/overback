import {PageToolbar} from '../../components/page-toolbar';
import {Table,TableHeader,TableBody,TableRow,TableHead,TableCell} from '../../components/ui/table';
import {Suspense} from 'react';
import {ModuleLoading} from '../../components/module-loading';
import Link from '../../components/ui/pending-link';
import {AdminShell} from '../../components/admin-shell';
import {Button} from '../../components/ui/button';
import {Input} from '../../components/ui/input';
import {Select} from '../../components/ui/select';
import {Card} from '../../components/ui/card';
import {RouteDialog} from '../../components/route-dialog';
import {SubmitButton} from '../../components/ui/submit-button';
import {Notice} from '../../components/ui/notice';
import {redirect} from 'next/navigation';
import {hasAuthConfig,serverAuth} from '../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels,type StaffAccess} from '../../lib/staff-access';
import {readStaffDirectory,manageableStaffRoles,isManagedRole,type StaffMember} from '../../lib/staff-management';
import {saveStaff} from './actions';
import {staffApplicationsEnabled} from '../../lib/staff-applications';
export const dynamic='force-dynamic';
const messages:Record<string,string>={saved:'تم حفظ العضوية وتسجيل التعديل في سجل التدقيق.',unchanged:'لا توجد تغييرات لحفظها.',invalid:'تحقق من البريد والدور والحالة.',denied:'هذه العملية غير مسموحة.', 'invalid-target':'لم يتم العثور على حساب مناسب ومؤكد، أو أن الإجراء غير صالح.',failed:'تعذر حفظ العضوية. حاول مجدداً.',unavailable:'إعداد الاتصال غير مكتمل.'};
const stateLabel=(active:boolean|null)=>active===null?'—':active?'نشط':'معطّل';
const dateLabel=(v:string)=>new Intl.DateTimeFormat('ar-YE',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Aden'}).format(new Date(v));
export default async function StaffPage({searchParams}:{searchParams:Promise<{status?:string|string[];new?:string;edit?:string;operation?:string}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth();
 const access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||access.role!=='owner')redirect('/');
 return <AdminShell title="إدارة الموظفين" roleLabel={staffRoleLabels[access.role]} owner active="staff"><Suspense key={JSON.stringify(await searchParams)} fallback={<ModuleLoading/>}><ModuleBody client={client} searchParams={searchParams} access={access}/></Suspense></AdminShell>;
}
async function ModuleBody({client,searchParams,access}:{access:StaffAccess;client:Awaited<ReturnType<typeof serverAuth>>;searchParams:Parameters<typeof StaffPage>[0]['searchParams']}){
 const directory=await readStaffDirectory(client,access),{status,new:formMode,edit,operation}=await searchParams;
 const editable=(m:StaffMember)=>!!m.email&&isManagedRole(m.role);
 const selected=typeof edit==='string'?directory?.members.find(m=>m.user_id===edit&&editable(m)):undefined;
 const editAction=(m:StaffMember)=>editable(m)?<div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link href={'/staff?edit='+encodeURIComponent(m.user_id)} warm>إدارة العضوية</Link></Button><Button asChild variant="ghost" className={m.active?'text-destructive':undefined}><Link href={'/staff?edit='+encodeURIComponent(m.user_id)+'&operation='+ (m.active?'disable':'enable')} warm>{m.active?'تعطيل العضوية':'إعادة التفعيل'}</Link></Button></div>:null;
 const names=new Map(directory?.members.map(m=>[m.user_id,m.email??m.user_id])??[]);

 return <>
 <p>إضافة موظف مسجل ومؤكد أو تعديل دوره وحالته. لا يمكن تعديل عضوية المالك من هذه الصفحة.</p>
 {staffApplicationsEnabled()&&<Button asChild variant="outline"><Link href="/staff/applications">طلبات الانضمام</Link></Button>}
 {typeof status==='string'&&Object.hasOwn(messages,status)&&<Notice error={!["saved","unchanged"].includes(status)}>{messages[status]}</Notice>}
 {!directory?<Notice error>تعذر تحميل قائمة الموظفين. لا تتوفر عمليات التعديل الآن.</Notice>:<>
 {edit&&!selected&&<Notice error>لا يمكن تعديل هذه العضوية من هنا.</Notice>}
 {(formMode==='1'||selected)&&<RouteDialog title={selected?'إدارة العضوية':'إضافة أو تعديل عضوية'} closeHref="/staff">
 <form action={saveStaff} className="staff-form">
 <label className="staff-email">البريد الإلكتروني للحساب<Input name="email" type="email" required maxLength={254} autoComplete="off" dir="ltr" defaultValue={selected?.email??''} readOnly={!!selected}/></label>
 <label>الدور<Select name="role" required defaultValue={selected?.role??'support'}>{manageableStaffRoles.map(role=><option key={role} value={role}>{staffRoleLabels[role]}</option>)}</Select></label>
 <label>الحالة<Select name="active" required defaultValue={String(selected&&operation==='disable'?false:selected&&operation==='enable'?true:selected?.active??true)}><option value="true">نشط</option><option value="false">معطّل</option></Select></label>
 <SubmitButton>حفظ العضوية</SubmitButton>
 </form></RouteDialog>}<Card className="staff-block"><PageToolbar title={'الموظفون ('+directory.members.length+')'}><Button asChild size="sm"><Link href="/staff?new=1">إضافة أو تعديل عضوية</Link></Button></PageToolbar>
 <div className="staff-mobile-records" aria-label="قائمة الموظفين">{directory.members.length===0?<p>لا يوجد موظفون.</p>:directory.members.map(m=><article className="staff-mobile-record" key={m.user_id}><div className="flex flex-wrap items-center justify-between gap-2"><strong>{staffRoleLabels[m.role]}</strong><span className={m.active?"staff-state staff-state-active":"staff-state staff-state-disabled"}>{stateLabel(m.active)}</span></div><bdi>{m.email??m.user_id}</bdi>{editAction(m)}</article>)}</div>
 <div className="staff-table-wrap staff-wide-table" tabIndex={0} role="region" aria-label="جدول الموظفين"><Table label="الموظفون" className="staff-table"><TableHeader><TableRow><TableHead>البريد</TableHead><TableHead>الدور</TableHead><TableHead>الحالة</TableHead><TableHead>الإجراء</TableHead></TableRow></TableHeader><TableBody>
 {directory.members.map(m=><TableRow key={m.user_id}><TableCell dir="ltr">{m.email??m.user_id}</TableCell><TableCell>{staffRoleLabels[m.role]}</TableCell><TableCell><span className={m.active?"staff-state staff-state-active":"staff-state staff-state-disabled"}>{stateLabel(m.active)}</span></TableCell><TableCell>{editAction(m)}</TableCell></TableRow>)}
 </TableBody></Table></div></Card>
 <Card className="staff-block"><h2>سجل التدقيق (آخر 50 تعديلاً)</h2>
 {directory.audit.length===0?<p>لا توجد تعديلات مسجلة بعد.</p>:<><div className="staff-mobile-records" aria-label="سجل التدقيق">{directory.audit.map(a=><article key={a.id} className="staff-mobile-record"><strong>{dateLabel(a.created_at)}</strong><dl><dt>الموظف</dt><dd><bdi>{names.get(a.target_id)??a.target_id}</bdi></dd><dt>المنفذ</dt><dd><bdi>{names.get(a.actor_id)??a.actor_id}</bdi></dd><dt>السابق</dt><dd>{a.previous_role?staffRoleLabels[a.previous_role]:'جديد'} / {stateLabel(a.previous_active)}</dd><dt>الجديد</dt><dd>{staffRoleLabels[a.new_role]} / {stateLabel(a.new_active)}</dd></dl></article>)}</div><div className="staff-table-wrap staff-wide-table" tabIndex={0} role="region" aria-label="جدول سجل التدقيق"><Table label="سجل تغييرات الموظفين" className="staff-table"><TableHeader><TableRow><TableHead>الموظف</TableHead><TableHead>المنفذ</TableHead><TableHead>السابق</TableHead><TableHead>الجديد</TableHead><TableHead>الوقت</TableHead></TableRow></TableHeader><TableBody>
 {directory.audit.map(a=><TableRow key={a.id}><TableCell dir="ltr">{names.get(a.target_id)??a.target_id}</TableCell><TableCell dir="ltr">{names.get(a.actor_id)??a.actor_id}</TableCell><TableCell>{a.previous_role?staffRoleLabels[a.previous_role]:'جديد'} / {stateLabel(a.previous_active)}</TableCell><TableCell>{staffRoleLabels[a.new_role]} / {stateLabel(a.new_active)}</TableCell><TableCell>{dateLabel(a.created_at)}</TableCell></TableRow>)}
 </TableBody></Table></div></>}</Card>
 </>}
 </>;
}
