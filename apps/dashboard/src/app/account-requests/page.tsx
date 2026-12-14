import {PagePagination} from '../../components/page-pagination';
import {PageToolbar} from '../../components/page-toolbar';
import {EmptyState} from '../../components/ui/empty-state';
import {Checkbox} from '../../components/ui/checkbox';
import {redirect} from 'next/navigation';
import Link from '../../components/ui/pending-link';
import {AdminShell} from '../../components/admin-shell';
import {Button} from '../../components/ui/button';
import {Card} from '../../components/ui/card';
import {Notice} from '../../components/ui/notice';
import {hasAuthConfig,serverAuth} from '../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../lib/staff-access';
import {accountDeletionQueue,loadAccountErasurePreflight} from '@overback/api';
import {reviewRequest} from './actions';
export const dynamic='force-dynamic';
export default async function AccountRequests({searchParams}:{searchParams:Promise<{page?:string;result?:string;inspect?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_ACCOUNT_DELETION_REQUESTS_ENABLED!=='true')redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||access.role!=='owner')redirect('/');
 const userId=access.userId;
 const p=await searchParams,page=/^\d{1,4}$/.test(p.page??'')?Math.min(Number(p.page),1000):0;
 const queue=await accountDeletionQueue(client,userId,page).catch(()=>null);
 const reviewEnabled=process.env.OVERBACK_ERASURE_PREFLIGHT_ENABLED==='true';
 const selected=reviewEnabled?queue?.rows.find(r=>r.state==='reviewing'&&r.id===p.inspect):undefined;
 const report=selected?await loadAccountErasurePreflight(client,userId,selected.id).catch(()=>null):null;
 const avatarEnabled=process.env.OVERBACK_AVATAR_PRIVACY_REVIEW_ENABLED==='true';
 let avatar:boolean|null=null;
 if(selected&&report&&avatarEnabled){try{const r=await client.rpc('overback_account_erasure_avatar_present',{p_actor:userId,p_request:selected.id});if(!r.error&&typeof r.data==='boolean')avatar=r.data}catch{}}
 const labels={orders:'الطلبات والسجلات المرتبطة',holds:'الحجوزات',coupon_history:'استخدامات الكوبونات',exchange_history:'الاستبدالات',reviews:'التقييمات',support:'الدعم',staff_history:'السجل الإداري',profile:'الملف الشخصي',addresses:'العناوين',shopping:'السلة والمفضلة',notifications:'الإشعارات',referrals:'الإحالات',sessions:'جلسات المصادقة'} as const;
 return <AdminShell title="طلبات حذف الحسابات" roleLabel={staffRoleLabels.owner} owner active="home">
 <PageToolbar title="طلبات حذف الحسابات"><Button asChild size="sm" variant="outline"><Link href="/">نظرة عامة</Link></Button></PageToolbar>
 <Notice>هذه قائمة مراجعة، وليست أداة حذف. تحقق من الالتزامات والسجلات المطلوب الاحتفاظ بها. لا يجوز اعتبار بدء المراجعة إتماماً لحذف الحساب.</Notice>
 {p.result==='saved'?<Notice>تم تسجيل بدء المراجعة.</Notice>:p.result?<Notice error>تعذر تحديث الطلب.</Notice>:null}
 {!queue?<Notice error>تعذر تحميل الطلبات.</Notice>:queue.rows.length===0?<EmptyState title="لا توجد طلبات مفتوحة." description="ستظهر طلبات العملاء عند تقديمها."/>:queue.rows.map(r=><Card key={r.id} className="grid gap-2"><h2 className="font-bold">{r.state==='requested'?'طلب جديد':'قيد المراجعة'}</h2><p><bdi>{r.email??r.user_id}</bdi></p><p>تاريخ الطلب: {new Intl.DateTimeFormat('ar-YE',{dateStyle:'medium',timeZone:'Asia/Aden'}).format(new Date(r.requested_at))}</p><p>{r.has_orders?'توجد طلبات مرتبطة.':'لا توجد طلبات مسجلة.'} {r.has_holds?'توجد حجوزات مرتبطة.':'لا توجد حجوزات مسجلة.'}</p>{r.staff_account&&<Notice error>الحساب مرتبط بعضوية أو طلب موظف؛ يحتاج معالجة إدارية منفصلة.</Notice>}{reviewEnabled&&r.state==='reviewing'&&<Button asChild variant="outline"><Link href={'/account-requests?page='+page+'&inspect='+r.id}>فحص البيانات المرتبطة</Link></Button>}{selected?.id===r.id&&(report?<section className="grid gap-2"><Notice>نتيجة قراءة فقط. وجود أو غياب هذه البيانات لا يسمح بالحذف؛ يلزم مراجعة السجلات المالية وسياسة الاحتفاظ وملفات التخزين قبل أي تنفيذ.</Notice>{(Object.keys(labels) as (keyof typeof labels)[]).map(k=><p key={k}>{labels[k]}: {report[k]?'توجد بيانات':'لم تُوجد بيانات ضمن الفحص'}</p>)}{avatarEnabled&&<p>الصورة الشخصية: {avatar===null?'تعذر التحقق':avatar?'توجد صورة محفوظة':'لا توجد صورة محفوظة'}</p>}</section>:<Notice error>تعذر فحص البيانات المرتبطة.</Notice>)}{r.state==='requested'&&<form action={reviewRequest} className="grid gap-3"><input type="hidden" name="request" value={r.id}/><label><Checkbox name="confirmed" value="yes" required/> أؤكد بدء المراجعة فقط، دون حذف أي بيانات.</label><Button type="submit" pendingLabel="جارٍ الحفظ…">بدء المراجعة</Button></form>}</Card>)}
 <PagePagination page={page} previousHref={page>0?'/account-requests?page='+(page-1):undefined} nextHref={queue?.more&&page<1000?'/account-requests?page='+(page+1):undefined}/></AdminShell>;
}
