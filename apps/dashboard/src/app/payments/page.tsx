import Link from 'next/link';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../components/admin-shell';
import {Card} from '../../components/ui/card';
import {Button} from '../../components/ui/button';
import {Input} from '../../components/ui/input';
import {Select} from '../../components/ui/select';
import {Notice} from '../../components/ui/notice';
import {SubmitButton} from '../../components/ui/submit-button';
import {RouteDialog} from '../../components/route-dialog';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../lib/staff-access';
import {paymentDestinationSchema,idSchema,transferStatusSchema} from '@overback/validation';
import {loadTransferQueue} from '@overback/api';
import {saveDestination,reviewPayment} from './actions';
export const dynamic='force-dynamic';
const labels={awaiting_proof:'بانتظار الإيصال',submitted:'بانتظار المراجعة',verified:'تم التحقق',rejected:'مرفوض — لا أموال مستلمة'} as const;
export default async function Payments({searchParams}:{searchParams:Promise<{tab?:string;new?:string;edit?:string;status?:string;result?:string;page?:string}>}){
 if(!hasAuthConfig())redirect('/');const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 const p=await searchParams,review=p.tab==='review',page=/^\d{1,5}$/.test(p.page??'')?Math.min(Number(p.page),10000):0,filter=transferStatusSchema.safeParse(p.status),edit=idSchema.safeParse(p.edit);
 const [accounts,regions,currencies,item]=await Promise.all([client.from('payment_destinations').select('*').order('provider').order('id').range(page*50,page*50+50),client.from('pricing_regions').select('id,name_ar').eq('active',true).order('name_ar'),client.from('currencies').select('code,name_ar').eq('enabled',true),edit.success?client.from('payment_destinations').select('*').eq('id',edit.data).maybeSingle():Promise.resolve({data:null,error:null})]);
 const parsed=paymentDestinationSchema.array().safeParse(accounts.data??[]),selected=paymentDestinationSchema.safeParse(item.data),d=selected.success?selected.data:null,failed=!!(accounts.error||regions.error||currencies.error||item.error)||!parsed.success;
 let queue:Awaited<ReturnType<typeof loadTransferQueue>>|null=null;if(review)try{queue=await loadTransferQueue(client,page,filter.success?filter.data:undefined)}catch{}
 const href=(n:number)=>'/payments?'+(review?'tab=review&':'')+'page='+n+(review&&filter.success?'&status='+filter.data:'');
 return <AdminShell title="المدفوعات والتحويلات" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='accountant'} inventory={access.role!=='accountant'} orders={access.role!=='accountant'} payments active="payments">
 <nav className="module-tabs"><Button asChild variant={!review?'default':'outline'}><Link href="/payments">حسابات التحويل</Link></Button><Button asChild variant={review?'default':'outline'}><Link href="/payments?tab=review">مراجعة التحويلات</Link></Button></nav>
 {p.result==='saved'?<Notice>تم حفظ العملية.</Notice>:p.result==='failed'||p.result==='invalid'?<Notice error>تعذر حفظ العملية. تحقق من المدخلات والحالة والصلاحيات.</Notice>:null}
 {review?<><nav className="module-tabs"><Button asChild variant={!filter.success?'default':'outline'}><Link href="/payments?tab=review">الكل</Link></Button>{Object.entries(labels).map(([v,label])=><Button key={v} asChild variant={p.status===v?'default':'outline'}><Link href={'/payments?tab=review&status='+v}>{label}</Link></Button>)}</nav>
 {!queue?<Notice error>تعذر تحميل التحويلات.</Notice>:!queue.rows.length?<Card>لا توجد تحويلات في هذه الصفحة.</Card>:queue.rows.map(t=><Card key={t.order_id}><h2 className="font-bold">طلب {t.order_id.slice(0,8)} — {labels[t.status]}</h2><p>الحساب: {t.destination_snapshot.provider} · <bdi>{t.destination_snapshot.account_number}</bdi></p><p>المبلغ المطلوب: {t.expected_amount} {t.currency_code}</p><p>مهلة رفع الإيصال: {new Date(t.proof_due_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})}</p>{t.customer_reference&&<p>مرجع العميل: <bdi>{t.customer_reference}</bdi></p>}
 {t.receipt_path&&<a className="font-bold text-[var(--brand)]" href={'/payments/receipt/'+t.order_id}>عرض الإيصال الخاص</a>}
 {t.status==='verified'&&<p>المبلغ المتحقق منه: {t.verified_amount} {t.currency_code} — المرجع: <bdi>{t.verified_reference}</bdi></p>}
 {t.review_note&&<p>ملاحظات المراجعة: {t.review_note}</p>}
 {t.status==='submitted'&&<details><summary className="cursor-pointer font-bold">التحقق من الأموال المستلمة</summary><form action={reviewPayment} className="grid gap-3 mt-3"><input type="hidden" name="order_id" value={t.order_id}/><input type="hidden" name="action" value="verify"/><label>المرجع الفعلي من كشف الحساب<Input name="reference" dir="ltr" required maxLength={120}/></label><label>المبلغ المستلم فعلياً ({t.currency_code})<Input name="amount" dir="ltr" inputMode="decimal" required maxLength={27}/></label><label>ملاحظات التحقق<Input name="note" required minLength={3} maxLength={500}/></label><label className="flex items-center gap-2"><input type="checkbox" name="confirmed" value="yes" required/>تحققت من وصول كامل المبلغ بالعملة المحددة إلى الحساب الفعلي، وليس من الصورة فقط.</label><SubmitButton>اعتماد التحويل</SubmitButton></form></details>}
 {(t.status==='submitted'||(t.status==='awaiting_proof'&&Date.parse(t.proof_due_at)<=Date.now()))&&<details><summary className="cursor-pointer font-bold">رفض التحويل وإلغاء الطلب</summary><form action={reviewPayment} className="grid gap-3 mt-3"><input type="hidden" name="order_id" value={t.order_id}/><input type="hidden" name="action" value="reject"/><label>سبب الرفض<Input name="note" required minLength={3} maxLength={500}/></label><label className="flex items-center gap-2"><input type="checkbox" name="confirmed" value="yes" required/>تحققت من عدم استلام أي أموال لهذا الطلب. سيُلغى الطلب ويُحرر المخزون.</label><SubmitButton variant="danger">رفض التحويل</SubmitButton></form></details>}
 </Card>)}</>:failed?<Notice error>تعذر تحميل حسابات التحويل. يجب تطبيق ترحيل المرحلة 09.</Notice>:<>
 <div className="flex justify-between items-center gap-2"><h2 className="font-bold">حسابات البنوك والمحافظ</h2><Button asChild><Link href={href(page)+'&new=1'}>+ إضافة حساب</Link></Button></div>
 {(p.new==='1'||d)&&<RouteDialog title={d?'تعديل حالة الحساب':'إضافة حساب تحويل'} closeHref={href(page)}><form action={saveDestination} className="grid gap-3"><input type="hidden" name="id" value={d?.id??''}/>{d?<Notice>{d.provider+' · '+d.beneficiary+' · '+d.account_number+' · '+d.currency_code+' — لتغيير بيانات الحساب أوقفه وأنشئ حساباً جديداً.'}</Notice>:<>
 <label>النوع<Select name="kind"><option value="bank">بنك</option><option value="wallet">محفظة إلكترونية</option></Select></label><label>اسم البنك أو المحفظة<Input name="provider" required maxLength={100}/></label><label>اسم المستفيد<Input name="beneficiary" required maxLength={120}/></label><label>رقم الحساب أو المحفظة<Input name="account_number" dir="ltr" required maxLength={100}/></label><label>العملة<Select name="currency_code" required>{(currencies.data??[]).map(c=><option key={c.code} value={c.code}>{c.name_ar}</option>)}</Select></label><label>المنطقة<Select name="region_id"><option value="">كل المناطق</option>{(regions.data??[]).map(r=><option key={r.id} value={r.id}>{r.name_ar}</option>)}</Select></label></>}
 <label>تعليمات التحويل<Input name="instructions" maxLength={500} defaultValue={d?.instructions??''}/></label><label>الحالة<Select name="active" defaultValue={String(d?.active??false)}><option value="false">غير نشط</option><option value="true">نشط</option></Select></label><SubmitButton>حفظ الحساب</SubmitButton></form></RouteDialog>}
 {parsed.success&&!parsed.data.length&&<Card>لم تُضف حسابات تحويل بعد.</Card>}
 {parsed.success&&parsed.data.slice(0,50).map(a=><Card key={a.id}><div className="flex justify-between items-start gap-2"><div><h3 className="font-bold">{a.provider} — {a.kind==='bank'?'بنك':'محفظة'}</h3><p>{a.beneficiary}</p><p><bdi>{a.account_number}</bdi> · {a.currency_code}</p><p>{a.active?'نشط':'غير نشط'} · {a.region_id?(regions.data??[]).find(r=>r.id===a.region_id)?.name_ar??'منطقة محددة':'كل المناطق'}</p></div><Button asChild variant="outline"><Link href={href(page)+'&edit='+a.id}>تعديل</Link></Button></div></Card>)}</>}
 <div className="flex gap-2">{page>0&&<Button asChild variant="outline"><Link href={href(page-1)}>السابق</Link></Button>}{(review?queue?.more:parsed.success&&parsed.data.length>50)&&<Button asChild variant="outline"><Link href={href(page+1)}>التالي</Link></Button>}</div>
 </AdminShell>
}
