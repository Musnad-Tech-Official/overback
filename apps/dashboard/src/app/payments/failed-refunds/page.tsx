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
import {recordRefund} from './actions';
export const dynamic='force-dynamic';
export default async function FailedRefunds({searchParams}:{searchParams:Promise<{page?:string;result?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_FAILED_PREPAID_REFUNDS_ENABLED!=='true')redirect('/payments');
 const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 const p=await searchParams,page=/^\d{1,5}$/.test(p.page??'')?Math.min(10000,Number(p.page)):0,data=await loadFailedPrepaidRefunds(client,page).catch(()=>null);
 return <AdminShell title="استرداد الطلبات غير المسلمة" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='accountant'} inventory={access.role!=='accountant'} orders={access.role!=='accountant'} payments active="payments">
 <Button asChild variant="outline"><Link href="/payments">العودة إلى المدفوعات</Link></Button>
 <Notice>يظهر الطلب المدفوع بالتحويل بعد فشل توصيله واستلامه في المخزن. ادفع كامل المبلغ فعلياً من الحساب الأصلي ثم سجل العملية؛ لا ينفذ النظام حوالة تلقائية.</Notice>
 {p.result&&<Notice error={p.result!=='saved'}>{p.result==='saved'?'تم تسجيل الاسترداد.':'تعذر تسجيل العملية. تحقق من المرجع والحساب والرصيد.'}</Notice>}
 {!data?<Notice error>تعذر تحميل قائمة الاسترداد.</Notice>:!data.rows.length?<Notice>لا توجد طلبات مؤهلة.</Notice>:data.rows.map(r=><Card key={r.order_id} className="grid gap-3"><h2 className="font-bold">طلب {r.order_id.slice(0,8)}</h2><p>الحساب الأصلي: {r.account_label}</p><strong>{r.amount} {r.currency_code}</strong>{r.status==='refunded'?<Notice>تم الاسترداد — {r.reference}</Notice>:<form action={recordRefund}><input type="hidden" name="order" value={r.order_id}/><input type="hidden" name="account" value={r.account_id}/><label>مرجع رد الأموال<Input name="reference" required minLength={3} maxLength={120}/></label><label>الملاحظات<Input name="note" required minLength={3} maxLength={500}/></label><label><input type="checkbox" name="confirmed" value="yes" required/> دفعت كامل المبلغ فعلياً للعميل.</label><Button type="submit" pendingLabel="جارٍ تسجيل الاسترداد…">تسجيل الاسترداد</Button></form>}</Card>)}
 <nav className="flex gap-2">{page>0&&<Button asChild variant="outline"><Link href={'/payments/failed-refunds?page='+(page-1)}>السابق</Link></Button>}{data?.more&&<Button asChild variant="outline"><Link href={'/payments/failed-refunds?page='+(page+1)}>التالي</Link></Button>}</nav></AdminShell>
}
