import {PageToolbar} from '../../components/page-toolbar';
import {ResponsiveRecords} from '../../components/responsive-records';
import {Badge} from '../../components/ui/badge';
import {EmptyState} from '../../components/ui/empty-state';
import {Plus,Users} from 'lucide-react';
import {Suspense} from 'react';
import {ModuleLoading} from '../../components/module-loading';
import Link from '../../components/ui/pending-link';
import {AdminShell} from '../../components/admin-shell';
import {Button} from '../../components/ui/button';
import {Input} from '../../components/ui/input';
import {Select} from '../../components/ui/select';
import {Card,CardHeader,CardTitle,CardDescription} from '../../components/ui/card';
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
export default async function StaffPage({searchParams}:{searchParams:Promise<{status?:string|string[];new?:string;edit?:string;operation?:string;role?:string}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth();
 const access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||access.role!=='owner')redirect('/');
 return <AdminShell title="إدارة الموظفين" role={access.role} active="staff"><Suspense key={JSON.stringify(await searchParams)} fallback={<ModuleLoading/>}><ModuleBody client={client} searchParams={searchParams} access={access}/></Suspense></AdminShell>;
}
async function ModuleBody({client,searchParams,access}:{access:StaffAccess;client:Awaited<ReturnType<typeof serverAuth>>;searchParams:Parameters<typeof StaffPage>[0]['searchParams']}){
 const directory=await readStaffDirectory(client,access),{status,new:formMode,edit,operation,role}=await searchParams;
 const editable=(m:StaffMember)=>!!m.email&&isManagedRole(m.role);
 const selected=typeof edit==='string'?directory?.members.find(m=>m.user_id===edit&&editable(m)):undefined;
 const editAction=(m:StaffMember)=>editable(m)?<div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link href={'/staff?edit='+encodeURIComponent(m.user_id)} warm>إدارة العضوية</Link></Button><Button asChild variant="ghost" className={m.active?'text-destructive':undefined}><Link href={'/staff?edit='+encodeURIComponent(m.user_id)+'&operation='+ (m.active?'disable':'enable')} warm>{m.active?'تعطيل العضوية':'إعادة التفعيل'}</Link></Button></div>:null;
 const names=new Map(directory?.members.map(m=>[m.user_id,m.email??m.user_id])??[]);

 return <>
 <PageToolbar title="إدارة الموظفين" pageHeading description="إدارة العضويات والأدوار دون تعديل عضوية المالك.">{staffApplicationsEnabled()&&<Button asChild variant="outline" size="sm"><Link href="/staff/applications"><Users aria-hidden="true"/>طلبات الانضمام</Link></Button>}</PageToolbar>
 {typeof status==='string'&&Object.hasOwn(messages,status)&&<Notice error={!["saved","unchanged"].includes(status)}>{messages[status]}</Notice>}
 {!directory?<Notice error>تعذر تحميل قائمة الموظفين. لا تتوفر عمليات التعديل الآن.</Notice>:<><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{[['إجمالي العضويات',directory.members.length],['نشطة',directory.members.filter(m=>m.active).length],['معطلة',directory.members.filter(m=>!m.active).length]].map(([label,value])=><Card key={String(label)}><CardHeader><CardDescription>{label}</CardDescription><CardTitle className="text-xl tabular-nums">{value}</CardTitle></CardHeader></Card>)}</div>
 {edit&&!selected&&<Notice error>لا يمكن تعديل هذه العضوية من هنا.</Notice>}
 {(formMode==='1'||selected)&&<RouteDialog title={selected?'إدارة العضوية':'إضافة أو تعديل عضوية'} closeHref="/staff">
 <form action={saveStaff} className="staff-form">
 {!selected&&<p className="staff-email text-sm text-muted-foreground">استخدم بريد حساب مسجّل ومؤكد. اختر الدور الذي يحتاجه الموظف فقط.</p>}
 <label className="staff-email">البريد الإلكتروني للحساب<Input name="email" type="email" required maxLength={254} autoComplete="off" dir="ltr" defaultValue={selected?.email??''} readOnly={!!selected}/></label>
 <label>الدور<Select name="role" required defaultValue={selected?.role??(role==='courier'?'courier':'')}><option value="" disabled>اختر صلاحية الموظف</option>{manageableStaffRoles.map(role=><option key={role} value={role}>{staffRoleLabels[role]}</option>)}</Select></label>
 <label>الحالة<Select name="active" required defaultValue={String(selected&&operation==='disable'?false:selected&&operation==='enable'?true:selected?.active??true)}><option value="true">نشط</option><option value="false">معطّل</option></Select></label>
 <SubmitButton>حفظ العضوية</SubmitButton>
 </form></RouteDialog>}<Card className="staff-block"><PageToolbar title={'الموظفون ('+directory.members.length+')'}><Button asChild size="sm"><Link href="/staff?new=1"><Plus aria-hidden="true"/>إضافة موظف</Link></Button><Button asChild variant="outline" size="sm"><Link href="/staff?new=1&role=courier">إضافة مندوب</Link></Button></PageToolbar>
 {directory.members.length?<ResponsiveRecords label="الموظفون" titleLabel="البريد / الحساب" columns={['الدور','الحالة']} rows={directory.members.map(m=>({id:m.user_id,title:m.email??m.user_id,fields:[{label:'الدور',value:staffRoleLabels[m.role]},{label:'الحالة',value:<Badge tone={m.active?'success':'neutral'}>{stateLabel(m.active)}</Badge>}],footerActions:editAction(m)}))}/>:<EmptyState title="لا يوجد موظفون." description="أضف عضوية لحساب مسجل ومؤكد."/>}</Card>
 <details className="staff-block"><summary className="cursor-pointer py-3 font-semibold">سجل التدقيق · آخر 50 تعديلًا</summary>{directory.audit.length?<ResponsiveRecords label="سجل تغييرات الموظفين" titleLabel="الموظف" columns={['المنفذ','السابق','الجديد','الوقت']} rows={directory.audit.map(a=>({id:a.id,title:names.get(a.target_id)??a.target_id,fields:[{label:'المنفذ',value:<bdi>{names.get(a.actor_id)??a.actor_id}</bdi>},{label:'السابق',value:(a.previous_role?staffRoleLabels[a.previous_role]:'جديد')+' / '+stateLabel(a.previous_active)},{label:'الجديد',value:staffRoleLabels[a.new_role]+' / '+stateLabel(a.new_active)},{label:'الوقت',value:dateLabel(a.created_at)}]}))}/>:<EmptyState title="لا توجد تعديلات مسجلة." description="تظهر تغييرات العضويات هنا."/>}</details>
 </>}
 </>;
}
