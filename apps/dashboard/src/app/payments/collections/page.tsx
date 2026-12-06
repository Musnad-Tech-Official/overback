import Link from 'next/link';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../../components/admin-shell';
import {Button} from '../../../components/ui/button';
import {Card} from '../../../components/ui/card';
import {Input} from '../../../components/ui/input';
import {Notice} from '../../../components/ui/notice';
import {SubmitButton} from '../../../components/ui/submit-button';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../lib/staff-access';
import {loadCollectionQueue} from '@overback/api';
import {receiveCollection} from './actions';
export const dynamic='force-dynamic';
export default async function CollectionsPage({searchParams}:{searchParams:Promise<{settled?:string;page?:string;result?:string}>}){
 if(!hasAuthConfig())redirect('/');const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 const p=await searchParams,settled=p.settled==='1',page=/^\d{1,5}$/.test(p.page??'')?Math.min(Number(p.page),10000):0,enabled=process.env.OVERBACK_DISPATCH_TEST_ENABLED==='true';
 let data:Awaited<ReturnType<typeof loadCollectionQueue>>|null=null;try{data=await loadCollectionQueue(client,settled,page)}catch{}
 const href=(n:number)=>'/payments/collections?settled='+(settled?'1':'0')+'&page='+n;
 return <AdminShell title="تسوية تحصيل المندوبين" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='accountant'} inventory={access.role!=='accountant'} orders={access.role!=='accountant'} payments active="payments">
 <Button asChild variant="outline"><Link href="/payments">المدفوعات</Link></Button>
 <nav className="module-tabs"><Button asChild variant={!settled?'default':'outline'}><Link href="/payments/collections">بعهدة المندوب</Link></Button><Button asChild variant={settled?'default':'outline'}><Link href="/payments/collections?settled=1">تم الاستلام</Link></Button></nav>
 {!enabled&&<Notice>التسوية الفعلية غير مفعلة حتى اكتمال المحاسبة.</Notice>}
 {p.result==='saved'?<Notice>تم تسجيل الاستلام.</Notice>:p.result?<Notice error>تعذر تسجيل الاستلام. تحقق من المبلغ.</Notice>:null}
 {!data?<Notice error>تعذر تحميل التحصيلات.</Notice>:!data.rows.length?<Card>لا توجد تحصيلات في هذه الحالة.</Card>:data.rows.map(o=><Card key={o.order_id} className="grid gap-3"><h2 className="font-bold">طلب {o.order_id.slice(0,8)} — {o.courier_label}</h2><strong>{o.amount} {o.currency_code}</strong><p>القيمة الأساسية المسجلة: {o.amount_yer} ر.ي</p>{o.received_at?<p>تم استلام {o.received_amount} {o.currency_code} · {o.note}</p>:<form action={receiveCollection} className="grid gap-2"><input type="hidden" name="order_id" value={o.order_id}/><label>المبلغ المستلم فعلياً ({o.currency_code})<Input name="amount" inputMode="decimal" required disabled={!enabled}/></label><label>ملاحظة الاستلام<Input name="note" minLength={3} maxLength={500} required disabled={!enabled}/></label><label><input type="checkbox" name="confirmed" value="yes" required disabled={!enabled}/> استلمت فعلياً كامل المبلغ من المندوب بنفس العملة.</label><SubmitButton disabled={!enabled}>تسجيل الاستلام</SubmitButton></form>}</Card>)}
 <div className="flex gap-2">{page>0&&<Button asChild variant="outline"><Link href={href(page-1)}>السابق</Link></Button>}{data?.more&&<Button asChild variant="outline"><Link href={href(page+1)}>التالي</Link></Button>}</div>
 </AdminShell>
}
