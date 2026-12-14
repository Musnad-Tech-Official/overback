import {Checkbox} from '../../../components/ui/checkbox';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../../components/admin-shell';
import {Button} from '../../../components/ui/button';
import {Card} from '../../../components/ui/card';
import {Input} from '../../../components/ui/input';
import {Notice} from '../../../components/ui/notice';
import Link from '../../../components/ui/pending-link';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../lib/staff-access';
import {loadFailedPrepaidRefunds} from '@overback/api';
import {recordRefund,cancelPaidOrder} from './actions';
import {returnFailureMessage} from '../../../lib/return-feedback';
import {idSchema} from '@overback/validation';
export const dynamic='force-dynamic';
export default async function FailedRefunds({searchParams}:{searchParams:Promise<{page?:string;result?:string;order?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_FAILED_PREPAID_REFUNDS_ENABLED!=='true')redirect('/payments');
 const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 const p=await searchParams,page=/^\d{1,5}$/.test(p.page??'')?Math.min(10000,Number(p.page)):0,data=await loadFailedPrepaidRefunds(client,page).catch(()=>null);
 return <AdminShell title="استرداد الطلبات غير المسلمة" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='accountant'} inventory={access.role!=='accountant'} orders={access.role!=='accountant'} payments active="payments">
 <Button asChild variant="outline"><Link href="/payments">العودة إلى المدفوعات</Link></Button>
 <Notice>يظهر الطلب المدفوع بالتحويل بعد فشل توصيله واستلامه في المخزن أو إلغائه قبل الشحن. ادفع كامل المبلغ فعلياً من الحساب الأصلي ثم سجل العملية؛ لا ينفذ النظام حوالة تلقائية.</Notice>
 {p.result&&<Notice error={!['saved','cancelled'].includes(p.result)}>{p.result==='saved'?'تم تسجيل الاسترداد.':p.result==='cancelled'?'تم إلغاء الطلب وتحرير الحجز. المبلغ بانتظار الاسترداد.':returnFailureMessage(p.result)}</Notice>}
 <Card className="grid gap-3"><h2 className="font-bold">إلغاء طلب محوّل قبل الشحن</h2><Notice>يمنع الإلغاء خروج الشحنة ويحرر حجز البضاعة. لا تسجل الاسترداد إلا بعد دفع المبلغ فعلياً.</Notice><form action={cancelPaidOrder} className="grid gap-2"><label>معرف الطلب<Input name="order" required dir="ltr" defaultValue={idSchema.safeParse(p.order).success?p.order:''}/></label><label>سبب الإلغاء<Input name="note" required minLength={3} maxLength={500}/></label><label><Checkbox name="confirmed" value="yes" required/> أؤكد إلغاء الطلب بالتنسيق مع العميل والمخزن</label><Button type="submit" pendingLabel="جارٍ الإلغاء…">إلغاء الطلب المدفوع</Button></form></Card>
 {!data?<Notice error>تعذر تحميل قائمة الاسترداد.</Notice>:!data.rows.length?<Notice>لا توجد طلبات مؤهلة.</Notice>:data.rows.map(r=><Card key={r.order_id} className="grid gap-3"><h2 className="font-bold">طلب {r.order_id.slice(0,8)}</h2><p>الحساب الأصلي: {r.account_label}</p><strong>{r.amount} {r.currency_code}</strong>{r.status==='refunded'?<Notice>تم الاسترداد — {r.reference}</Notice>:<form action={recordRefund}><input type="hidden" name="order" value={r.order_id}/><input type="hidden" name="account" value={r.account_id}/><label>مرجع رد الأموال<Input name="reference" required minLength={3} maxLength={120}/></label><label>الملاحظات<Input name="note" required minLength={3} maxLength={500}/></label><label><Checkbox name="confirmed" value="yes" required/> دفعت كامل المبلغ فعلياً للعميل.</label><Button type="submit" pendingLabel="جارٍ تسجيل الاسترداد…">تسجيل الاسترداد</Button></form>}</Card>)}
 <nav className="flex gap-2">{page>0&&<Button asChild variant="outline"><Link href={'/payments/failed-refunds?page='+(page-1)}>السابق</Link></Button>}{data?.more&&<Button asChild variant="outline"><Link href={'/payments/failed-refunds?page='+(page+1)}>التالي</Link></Button>}</nav></AdminShell>
}
