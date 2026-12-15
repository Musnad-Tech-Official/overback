import {Checkbox} from '../../../components/ui/checkbox';
import Link from '../../../components/ui/pending-link';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../../components/admin-shell';
import {Button} from '../../../components/ui/button';
import {Card} from '../../../components/ui/card';
import {Select} from '../../../components/ui/select';
import {Input} from '../../../components/ui/input';
import {Notice} from '../../../components/ui/notice';
import {SubmitButton} from '../../../components/ui/submit-button';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../lib/staff-access';
import {loadCollectionQueue,loadSettlementCashOptions} from '@overback/api';
import {receiveCollection} from './actions';
export const dynamic='force-dynamic';
export default async function CollectionsPage({searchParams}:{searchParams:Promise<{settled?:string;page?:string;result?:string}>}){
 if(!hasAuthConfig())redirect('/');const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 const p=await searchParams,settled=p.settled==='1',page=/^\d{1,5}$/.test(p.page??'')?Math.min(Number(p.page),10000):0,flagsEnabled=process.env.OVERBACK_DISPATCH_TEST_ENABLED==='true'&&process.env.OVERBACK_FINANCE_SETUP_ENABLED==='true';
 const [data,options]=await Promise.all([loadCollectionQueue(client,settled,page).catch(()=>null),!settled&&flagsEnabled?loadSettlementCashOptions(client).catch(()=>null):Promise.resolve(null)]);
 const enabled=flagsEnabled&&options?.enabled===true&&!options.truncated;
 const href=(n:number)=>'/payments/collections?settled='+(settled?'1':'0')+'&page='+n;
 return <AdminShell title="تسوية تحصيل المندوبين" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='accountant'} inventory={access.role!=='accountant'} orders={access.role!=='accountant'} payments active="payments">
 <Button asChild variant="outline"><Link href="/payments">المدفوعات</Link></Button>
 <nav className="module-tabs" aria-label="حالة التحصيل"><Button asChild variant={!settled?'default':'outline'}><Link href="/payments/collections">بعهدة المندوب</Link></Button><Button asChild variant={settled?'default':'outline'}><Link href="/payments/collections?settled=1">تم الاستلام</Link></Button></nav>
 {!settled&&!flagsEnabled&&<Notice>التسوية الفعلية غير مفعلة حتى اكتمال المحاسبة.</Notice>}{!settled&&flagsEnabled&&!options&&<Notice error>تعذر التحقق من الصناديق المالية. حدّث الصفحة قبل تسجيل الاستلام.</Notice>}{!settled&&flagsEnabled&&options&&!options.enabled&&<Notice>المحاسبة غير مفعلة بعد.</Notice>}{options?.truncated&&<Notice error>تجاوز عدد الصناديق حد الاختيار الآمن.</Notice>}
 {p.result==='saved'?<Notice>تم تسجيل الاستلام. يمكنك مراجعة سجل العمليات المستلمة.</Notice>:p.result==='amount-mismatch'?<Notice error>المبلغ لا يطابق التحصيل المسجل. راجع العهدة ولا تسجل مبلغاً غير مطابق.</Notice>:p.result==='settlement-conflict'?<Notice error>سُجلت تسوية مختلفة لهذا الطلب. راجع سجل الاستلام قبل إعادة المحاولة.</Notice>:p.result==='account-unavailable'?<Notice error>الصندوق غير نشط أو لا يطابق العملة. اختر صندوقاً صالحاً.</Notice>:p.result==='journal-required'?<Notice error>قيد التسليم المالي غير مكتمل. راجع المحاسبة قبل الاستلام.</Notice>:p.result==='disabled'?<Notice error>التسوية غير مفعلة.</Notice>:p.result?<Notice error>تعذر تأكيد تسجيل الاستلام. راجع السجل قبل إعادة المحاولة.</Notice>:null}
 {!data?<Notice error>تعذر تحميل التحصيلات.</Notice>:!data.rows.length?<Card>لا توجد تحصيلات في هذه الحالة.</Card>:data.rows.map(o=><Card key={o.order_id} className="operation-card grid gap-3"><h2 className="font-bold">طلب {o.order_id.slice(0,8)} — {o.courier_label}</h2><strong>{o.amount} {o.currency_code}</strong><p>القيمة الأساسية المسجلة: {o.amount_yer} ر.ي</p><p>وقت التحصيل: {new Date(o.collected_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})}</p>{o.received_at?<p>وقت الاستلام: {new Date(o.received_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})} · تم استلام {o.received_amount} {o.currency_code} · {o.note} · {o.receiving_account_label??'استلام سابق بلا حساب مرتبط'}</p>:<form action={receiveCollection} className="grid gap-2"><input type="hidden" name="order_id" value={o.order_id}/>{enabled&&!options?.accounts.some(a=>a.currency_code===o.currency_code)&&<Notice error>لا يوجد صندوق نشط بالعملة المطلوبة. أضف أو فعّل صندوقاً مطابقاً من الحسابات المالية.</Notice>}<label>الصندوق المستلم<Select name="subaccount_id" required disabled={!enabled||!options?.accounts.some(a=>a.currency_code===o.currency_code)}><option value="">اختر صندوقاً بنفس العملة</option>{options?.accounts.filter(a=>a.currency_code===o.currency_code).map(a=><option key={a.id} value={a.id}>{a.label}</option>)}</Select></label><label>المبلغ المستلم فعلياً ({o.currency_code})<Input name="amount" inputMode="decimal" required disabled={!enabled}/></label><label>ملاحظة الاستلام<Input name="note" minLength={3} maxLength={500} required disabled={!enabled}/></label><label className="operation-check"><Checkbox name="confirmed" value="yes" required disabled={!enabled}/> استلمت فعلياً كامل المبلغ من المندوب بنفس العملة.</label><SubmitButton disabled={!enabled||!options?.accounts.some(a=>a.currency_code===o.currency_code)}>تسجيل الاستلام</SubmitButton></form>}</Card>)}
 <div className="operation-pagination">{page>0&&<Button asChild variant="outline"><Link href={href(page-1)}>السابق</Link></Button>}{data?.more&&<Button asChild variant="outline"><Link href={href(page+1)}>التالي</Link></Button>}</div>
 </AdminShell>
}
