import {redirect} from 'next/navigation';
import Link from '../../components/ui/pending-link';
import {AdminShell} from '../../components/admin-shell';
import {Button} from '../../components/ui/button';
import {Card} from '../../components/ui/card';
import {Notice} from '../../components/ui/notice';
import {hasAuthConfig,serverAuth} from '../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../lib/staff-access';
import {accountDeletionQueue} from '@overback/api';
import {reviewRequest} from './actions';
export const dynamic='force-dynamic';
export default async function AccountRequests({searchParams}:{searchParams:Promise<{page?:string;result?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_ACCOUNT_DELETION_REQUESTS_ENABLED!=='true')redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||access.role!=='owner')redirect('/');
 const {data,error}=await client.auth.getUser();if(error||!data.user)redirect('/');
 const p=await searchParams,page=/^\d{1,4}$/.test(p.page??'')?Math.min(Number(p.page),1000):0;
 const queue=await accountDeletionQueue(client,data.user.id,page).catch(()=>null);
 return <AdminShell title="طلبات حذف الحسابات" roleLabel={staffRoleLabels.owner} owner active="home">
 <Button asChild variant="outline"><Link href="/">نظرة عامة</Link></Button>
 <Notice>هذه قائمة مراجعة، وليست أداة حذف. تحقق من الالتزامات والسجلات المطلوب الاحتفاظ بها. لا يجوز اعتبار بدء المراجعة إتماماً لحذف الحساب.</Notice>
 {p.result==='saved'?<Notice>تم تسجيل بدء المراجعة.</Notice>:p.result?<Notice error>تعذر تحديث الطلب.</Notice>:null}
 {!queue?<Notice error>تعذر تحميل الطلبات.</Notice>:queue.rows.length===0?<Card>لا توجد طلبات مفتوحة.</Card>:queue.rows.map(r=><Card key={r.id} className="grid gap-2"><h2 className="font-bold">{r.state==='requested'?'طلب جديد':'قيد المراجعة'}</h2><p><bdi>{r.email??r.user_id}</bdi></p><p>تاريخ الطلب: {new Intl.DateTimeFormat('ar-YE',{dateStyle:'medium',timeZone:'Asia/Aden'}).format(new Date(r.requested_at))}</p><p>{r.has_orders?'توجد طلبات مرتبطة.':'لا توجد طلبات مسجلة.'} {r.has_holds?'توجد حجوزات مرتبطة.':'لا توجد حجوزات مسجلة.'}</p>{r.staff_account&&<Notice error>الحساب مرتبط بعضوية أو طلب موظف؛ يحتاج معالجة إدارية منفصلة.</Notice>}{r.state==='requested'&&<form action={reviewRequest} className="grid gap-3"><input type="hidden" name="request" value={r.id}/><label><input type="checkbox" name="confirmed" value="yes" required/> أؤكد بدء المراجعة فقط، دون حذف أي بيانات.</label><Button type="submit" pendingLabel="جارٍ الحفظ…">بدء المراجعة</Button></form>}</Card>)}
 <div className="flex gap-2">{page>0&&<Button asChild variant="outline"><Link href={'/account-requests?page='+(page-1)}>السابق</Link></Button>}{queue?.more&&<Button asChild variant="outline"><Link href={'/account-requests?page='+(page+1)}>التالي</Link></Button>}</div></AdminShell>;
}
