import Link from '../../components/ui/pending-link';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../components/admin-shell';
import {Button} from '../../components/ui/button';
import {Card} from '../../components/ui/card';
import {Input} from '../../components/ui/input';
import {Notice} from '../../components/ui/notice';
import {SubmitButton} from '../../components/ui/submit-button';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../lib/staff-access';
import {loadCourierQueue,orderStatusLabels} from '@overback/api';
import {updateDelivery} from './actions';
export const dynamic='force-dynamic';
export default async function CourierPage({searchParams}:{searchParams:Promise<{page?:string;result?:string}>}){
 if(!hasAuthConfig())redirect('/');const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||access.role!=='courier')redirect('/');
 const p=await searchParams,page=/^\d{1,5}$/.test(p.page??'')?Math.min(Number(p.page),10000):0,enabled=process.env.OVERBACK_DISPATCH_TEST_ENABLED==='true';
 let data:Awaited<ReturnType<typeof loadCourierQueue>>|null=null;try{data=await loadCourierQueue(client,page)}catch{}
 return <AdminShell title="مهام التوصيل" roleLabel={staffRoleLabels.courier} owner={false} active="courier" courier>
 {!enabled&&<Notice>عمليات التسليم والتحصيل غير مفعلة حالياً.</Notice>}
 {p.result==='saved'?<Notice>تم تسجيل نتيجة التوصيل.</Notice>:p.result?<Notice error>تعذر حفظ العملية. تحقق من الحالة والمبلغ.</Notice>:null}
 <Button asChild variant="outline"><Link href="/courier">تحديث الطلبات</Link></Button>
 {!data?<Notice error>تعذر تحميل مهام التوصيل.</Notice>:!data.rows.length?<Card>لا توجد طلبات مسندة إليك للتوصيل.</Card>:data.rows.map(o=><Card key={o.order_id} className="grid gap-3"><h2 className="font-bold">طلب {o.order_id.slice(0,8)} · {orderStatusLabels[o.status]}</h2><p>{o.area_name}</p>{o.status==='out_for_delivery'&&<><p>{o.recipient}</p><p dir="ltr">{o.phone}</p><p>{o.details}</p><strong>{o.payment_method==='cash_on_delivery'?'المبلغ المطلوب عند الاستلام: '+o.due_at_delivery+' '+o.currency_code:'مدفوع بالتحويل — لا تستلم مبلغاً إضافياً'}</strong>
 <details><summary>تأكيد التسليم</summary><form action={updateDelivery} className="grid gap-2 mt-2"><input type="hidden" name="order_id" value={o.order_id}/><input type="hidden" name="outcome" value="delivered"/>{o.payment_method==='cash_on_delivery'?<label>المبلغ المستلم فعلياً ({o.currency_code})<Input name="amount" inputMode="decimal" required disabled={!enabled}/></label>:<input type="hidden" name="amount" value="0"/>}<label>ملاحظة التسليم<Input name="note" required minLength={3} maxLength={500} disabled={!enabled}/></label><label><input type="checkbox" name="confirmed" value="yes" required disabled={!enabled}/> سلمت كامل الطلب وتحققت من المبلغ المطلوب.</label><SubmitButton disabled={!enabled}>تأكيد التسليم</SubmitButton></form></details>
 <details><summary>تعذر التوصيل</summary><form action={updateDelivery} className="grid gap-2 mt-2"><input type="hidden" name="order_id" value={o.order_id}/><input type="hidden" name="outcome" value="delivery_failed"/><input type="hidden" name="amount" value="0"/><label>سبب التعذر<Input name="note" minLength={3} maxLength={500} required disabled={!enabled}/></label><label><input type="checkbox" name="confirmed" value="yes" required disabled={!enabled}/> لم أستلم أي مبلغ وسأعيد البضاعة للمخزن.</label><SubmitButton disabled={!enabled} variant="outline">تسجيل تعذر التوصيل</SubmitButton></form></details></>}
 {o.collected_amount!==null&&<p>المبلغ المحصل: {o.collected_amount} {o.currency_code} — {o.settled_at?'تم التسليم للمحاسب':'بعهدتك حتى التسوية'}</p>}{o.outcome_note&&<p>{o.outcome_note}</p>}
 </Card>)}
 <div className="flex gap-2">{page>0&&<Button asChild variant="outline"><Link href={'/courier?page='+(page-1)}>السابق</Link></Button>}{data?.more&&<Button asChild variant="outline"><Link href={'/courier?page='+(page+1)}>التالي</Link></Button>}</div>
 </AdminShell>
}
