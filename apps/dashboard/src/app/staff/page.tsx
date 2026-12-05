import {redirect} from 'next/navigation';
import {hasAuthConfig,serverAuth} from '../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../lib/staff-access';
import {readStaffDirectory,manageableStaffRoles} from '../../lib/staff-management';
import {saveStaff} from './actions';
export const dynamic='force-dynamic';
const messages:Record<string,string>={saved:'تم حفظ العضوية وتسجيل التعديل في سجل التدقيق.',unchanged:'لا توجد تغييرات لحفظها.',invalid:'تحقق من البريد والدور والحالة.',denied:'هذه العملية غير مسموحة.', 'invalid-target':'لم يتم العثور على حساب مناسب ومؤكد، أو أن الإجراء غير صالح.',failed:'تعذر حفظ العضوية. حاول مجدداً.',unavailable:'إعداد الاتصال غير مكتمل.'};
const stateLabel=(active:boolean|null)=>active===null?'—':active?'نشط':'معطّل';
const dateLabel=(v:string)=>new Intl.DateTimeFormat('ar-YE',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Aden'}).format(new Date(v));
export default async function StaffPage({searchParams}:{searchParams:Promise<{status?:string|string[]}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth();
 const access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||access.role!=='owner')redirect('/');
 const directory=await readStaffDirectory(client),{status}=await searchParams;
 const names=new Map(directory?.members.map(m=>[m.user_id,m.email??m.user_id])??[]);
 return <main className="staff-main"><section className="staff-panel">
 <span className="brand">overback</span><h1>إدارة الموظفين</h1><p>إضافة موظف مسجل ومؤكد أو تعديل دوره وحالته. لا يمكن تعديل عضوية المالك من هذه الصفحة.</p><p><a href="/">العودة إلى لوحة الإدارة</a></p>
 {typeof status==='string'&&Object.hasOwn(messages,status)&&<p role="status">{messages[status]}</p>}
 {!directory?<p role="alert">تعذر تحميل قائمة الموظفين. لا تتوفر عمليات التعديل الآن.</p>:<>
 <div className="staff-block"><h2>إضافة أو تعديل عضوية</h2>
 <form action={saveStaff} className="staff-form">
 <label className="staff-email">البريد الإلكتروني للحساب<input name="email" type="email" required maxLength={254} autoComplete="off" dir="ltr"/></label>
 <label>الدور<select name="role" required defaultValue="support">{manageableStaffRoles.map(role=><option key={role} value={role}>{staffRoleLabels[role]}</option>)}</select></label>
 <label>الحالة<select name="active" required defaultValue="true"><option value="true">نشط</option><option value="false">معطّل</option></select></label>
 <button>حفظ العضوية</button>
 </form></div>
 <div className="staff-block"><h2>الموظفون ({directory.members.length})</h2>
 <div className="staff-table-wrap" tabIndex={0} role="region" aria-label="جدول الموظفين"><table className="staff-table"><thead><tr><th>البريد</th><th>الدور</th><th>الحالة</th></tr></thead><tbody>
 {directory.members.map(m=><tr key={m.user_id}><td dir="ltr">{m.email??m.user_id}</td><td>{staffRoleLabels[m.role]}</td><td><span className={m.active?"staff-state staff-state-active":"staff-state staff-state-disabled"}>{stateLabel(m.active)}</span></td></tr>)}
 </tbody></table></div></div>
 <div className="staff-block"><h2>سجل التدقيق (آخر 50 تعديلاً)</h2>
 {directory.audit.length===0?<p>لا توجد تعديلات مسجلة بعد.</p>:<div className="staff-table-wrap" tabIndex={0} role="region" aria-label="جدول سجل التدقيق"><table className="staff-table"><thead><tr><th>الموظف</th><th>المنفذ</th><th>السابق</th><th>الجديد</th><th>الوقت</th></tr></thead><tbody>
 {directory.audit.map(a=><tr key={a.id}><td dir="ltr">{names.get(a.target_id)??a.target_id}</td><td dir="ltr">{names.get(a.actor_id)??a.actor_id}</td><td>{a.previous_role?staffRoleLabels[a.previous_role]:'جديد'} / {stateLabel(a.previous_active)}</td><td>{staffRoleLabels[a.new_role]} / {stateLabel(a.new_active)}</td><td>{dateLabel(a.created_at)}</td></tr>)}
 </tbody></table></div>}</div>
 </>}
 </section></main>;
}
