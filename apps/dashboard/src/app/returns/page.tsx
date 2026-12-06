import {randomUUID} from 'node:crypto';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../components/admin-shell';
import Link from '../../components/ui/pending-link';
import {Button} from '../../components/ui/button';
import {Card} from '../../components/ui/card';
import {Input} from '../../components/ui/input';
import {Select} from '../../components/ui/select';
import {Notice} from '../../components/ui/notice';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../lib/staff-access';
import {loadCustomerReturns} from '@overback/api';
import {requestReturn,reviewReturn,updateReturnPolicy} from './actions';
export const dynamic='force-dynamic';
const labels={requested:'بانتظار المراجعة',approved:'بانتظار استلام البضاعة',rejected:'مرفوض',received:'بانتظار دفع الاسترداد',refunded:'تم الاسترداد'};
export default async function ReturnsPage({searchParams}:{searchParams:Promise<{page?:string;result?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_RETURNS_ENABLED!=='true')redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!['owner','admin','sales','inventory','accountant'].includes(access.role))redirect('/');
 const manage=['owner','admin','sales'].includes(access.role),stock=['owner','admin','inventory'].includes(access.role),finance=['owner','admin','accountant'].includes(access.role),policy=['owner','admin'].includes(access.role),p=await searchParams,page=/^\d{1,5}$/.test(p.page??'')?Math.min(10000,Number(p.page)):0;
 const data=await loadCustomerReturns(client,page,false).catch(()=>null);
 return <AdminShell title="المرتجعات والاسترداد" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={policy} inventory={stock} orders={manage} payments={finance} active={finance&&!manage?'payments':stock&&!manage?'inventory':'orders'}>
 <Notice>الإرجاع الكامل للمنتجات بعد التسليم. لا تسجل صرف الاسترداد إلا بعد دفع المبلغ فعلياً. الإرجاع الجزئي ومرتجعات الكاشير غير مدعومة في هذه الدفعة.</Notice>
 {p.result&&<Notice error={p.result!=='saved'}>{p.result==='saved'?'تم تسجيل العملية.':'تعذر تنفيذ العملية. تحقق من الحالة والسياسة والصلاحيات والحساب الأصلي.'}</Notice>}
 {manage&&<Card className="grid gap-3"><h2 className="font-bold">طلب إرجاع جديد</h2><form action={requestReturn}><input type="hidden" name="id" value={randomUUID()}/><label>المعرف الكامل للطلب<Input name="order" required dir="ltr"/></label><label>سبب الإرجاع<Input name="note" required minLength={3} maxLength={500}/></label><label><input type="checkbox" name="confirmed" value="yes" required/> أؤكد طلب إرجاع كامل المنتجات</label><Button type="submit" pendingLabel="جارٍ التسجيل…">تسجيل المرتجع</Button></form></Card>}
 {policy&&<Card className="grid gap-3"><h2 className="font-bold">ضبط سياسة الإرجاع</h2><form action={updateReturnPolicy}><label>نوع السياسة<Select name="kind"><option value="category">تصنيف</option><option value="product">منتج</option></Select></label><label>معرف المنتج أو التصنيف<Input name="target" required dir="ltr"/></label><label>الإرجاع<Select name="allowed"><option value="false">غير مسموح</option><option value="true">مسموح</option></Select></label><label>مدة الإرجاع بالأيام<Input name="days" type="number" min={0} max={90} defaultValue={0} required/></label><label><input type="checkbox" name="delivery" value="yes"/> يشمل استرداد رسوم التوصيل</label><label><input type="checkbox" name="confirmed" value="yes" required/> أؤكد السياسة</label><Button type="submit">حفظ السياسة</Button></form></Card>}
 {!data?<Notice error>تعذر تحميل المرتجعات.</Notice>:data.rows.length===0?<Notice>لا توجد مرتجعات.</Notice>:data.rows.map(r=><Card key={r.id} className="grid gap-3"><div className="flex flex-wrap justify-between gap-2"><strong>مرتجع {r.id.slice(0,8)}</strong><span>{labels[r.status]}</span></div><p>الطلب: <bdi>{r.order_id}</bdi></p><p>{r.reason}</p><strong>{r.refund_amount} {r.currency_code}</strong>
 {((r.status==='requested'&&manage)||(r.status==='approved'&&stock)||(r.status==='received'&&finance&&r.refund_account_id))&&<form action={reviewReturn}><input type="hidden" name="id" value={r.id}/>{r.status==='received'&&<><input type="hidden" name="account" value={r.refund_account_id??''}/><label>مرجع عملية الدفع الفعلي<Input name="reference" required minLength={3} maxLength={120}/></label></>}<label>ملاحظات العملية<Input name="note" required minLength={3} maxLength={500}/></label><label><input type="checkbox" name="confirmed" value="yes" required/> أؤكد العملية فعلياً</label><div className="flex flex-wrap gap-2">{r.status==='requested'?<><Button name="action" value="approve" type="submit">اعتماد الطلب</Button><Button name="action" value="reject" type="submit" variant="outline">رفض</Button></>:r.status==='approved'?<><Button name="action" value="restock" type="submit">استلام كامل صالح للبيع</Button><Button name="action" value="discard" type="submit" variant="outline">استلام كامل غير صالح للبيع</Button></>:<Button name="action" value="refund" type="submit">تسجيل الاسترداد المدفوع</Button>}</div></form>}
 {r.status==='received'&&finance&&!r.refund_account_id&&<Notice>يجب تسوية التحصيل في الحساب الأصلي قبل الاسترداد.</Notice>}</Card>)}
 <nav className="flex gap-2">{page>0&&<Button asChild variant="outline"><Link href={'/returns?page='+(page-1)}>السابق</Link></Button>}{data?.more&&<Button asChild variant="outline"><Link href={'/returns?page='+(page+1)}>التالي</Link></Button>}</nav>
 </AdminShell>
}
