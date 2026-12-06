import Link from 'next/link';
import {randomUUID} from 'node:crypto';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../../components/admin-shell';
import {Card} from '../../../components/ui/card';
import {Button} from '../../../components/ui/button';
import {Input} from '../../../components/ui/input';
import {Select} from '../../../components/ui/select';
import {Notice} from '../../../components/ui/notice';
import {RouteDialog} from '../../../components/route-dialog';
import {SubmitButton} from '../../../components/ui/submit-button';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../lib/staff-access';
import {loadFinanceSubaccounts,loadOpeningPreview,loadOpeningProposals,loadOpeningRates} from '@overback/api';
import {ledgerMicros,ledgerDisplay} from '@overback/validation';
import {saveOpening,reviewOpening} from './actions';
export const dynamic='force-dynamic';
const root='/payments/opening';
const labels={draft:'مسودة',approved:'معتمدة — غير مرحلة',rejected:'مرفوضة',revoked:'ملغى اعتمادها',posted:'مرحّلة محاسبياً'} as const;
const money=(v:string)=>ledgerDisplay(ledgerMicros(v));
export default async function OpeningPage({searchParams}:{searchParams:Promise<{page?:string;new?:string;result?:string}>}){
 if(!hasAuthConfig())redirect('/');const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 const p=await searchParams,page=/^\d{1,5}$/.test(p.page??'')?Math.min(Number(p.page),10000):0;
 const enabled=process.env.OVERBACK_FINANCE_SETUP_ENABLED==='true';
 const [preview,proposals]=await Promise.all([loadOpeningPreview(client).catch(()=>null),loadOpeningProposals(client,page).catch(()=>null)]);
 let accounts:Awaited<ReturnType<typeof loadFinanceSubaccounts>>['rows']|null=null;
 if(preview){try{const rows:Awaited<ReturnType<typeof loadFinanceSubaccounts>>['rows']=[];let more=true;for(let i=0;i<3&&more;i++){const data=await loadFinanceSubaccounts(client,i);rows.push(...data.rows);more=data.more}if(!more&&BigInt(rows.length)===BigInt(preview.subaccount_count))accounts=rows}catch{}}
 let rates:Awaited<ReturnType<typeof loadOpeningRates>>['rows']|null=null;let rateLimit=false;
 if(enabled&&p.new==='1'&&accounts){try{const lists=await Promise.all((['SAR','USD'] as const).filter(c=>accounts!.some(a=>a.currency_code===c)).map(c=>loadOpeningRates(client,c)));rates=lists.flatMap(l=>l.rows);rateLimit=lists.some(l=>l.more)}catch{}}

 return <AdminShell title="التسويات الافتتاحية" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='accountant'} inventory={access.role!=='accountant'} orders={access.role!=='accountant'} payments active="payments">
 <nav className="module-tabs"><Button asChild variant="outline"><Link href="/payments/accounts">الحسابات المالية</Link></Button><Button asChild variant="outline"><Link href="/payments/trial-balance">ميزان المراجعة</Link></Button><Button asChild><Link href={root}>التسويات الافتتاحية</Link></Button></nav>
 <Notice>الاعتماد هنا لا يرحّل قيداً مالياً. يجب إثبات مصادر تمويل المخزون والالتزامات والأرصدة بشكل مستقل.</Notice>
 {!enabled&&<Notice>الإعداد والاعتماد معطلان في هذه النسخة.</Notice>}
 {p.result==='prepared'?<Notice>حُفظت المسودة دون ترحيل.</Notice>:p.result==='reviewed'?<Notice>حُفظ القرار دون ترحيل.</Notice>:p.result?<Notice error>تعذر إتمام العملية. تحقق من البيانات والصلاحيات وحالة المخزون.</Notice>:null}
 {preview?<Card><p>قيمة المخزون المسجلة: <bdi>{money(preview.inventory_value_yer)}</bdi> ر.ي</p><p>عدد القيود: {preview.journal_count}</p>{enabled&&!preview.opening_posted&&<Button asChild><Link href={root+'?new=1'}>إعداد مسودة</Link></Button>}</Card>:<Notice error>تعذر تحميل معاينة المخزون.</Notice>}
 {!proposals?<Notice error>تعذر تحميل التسويات. تحقق من تطبيق الترحيل.</Notice>:!proposals.rows.length?<Card>لا توجد تسويات في هذه الصفحة.</Card>:proposals.rows.map(o=><Card key={o.id} className="grid gap-3"><div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold">{labels[o.status]}</h2><bdi>{o.business_date}</bdi></div><p>مرجع الإثبات: {o.evidence_reference}</p>{o.journal_id&&<p>مرجع القيد: <bdi>{o.journal_id}</bdi></p>}{o.posted_at&&<p>تاريخ الترحيل: {new Date(o.posted_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})}</p>}<p>المخزون: <bdi>{money(o.inventory_snapshot.value_yer)}</bdi> ر.ي</p><p>حقوق الملكية الموثقة: <bdi>{money(o.funding_equity_yer)}</bdi> ر.ي</p><div className="overflow-x-auto"><table className="w-full text-sm text-start"><thead><tr>{['الحساب','العملة','المبلغ','سعر الصرف','القيمة بالريال'].map(h=><th key={h} scope="col" className="p-2 text-start">{h}</th>)}</tr></thead><tbody>{o.subaccount_snapshot.map(a=><tr key={a.subaccount_id} className="border-t"><th scope="row" className="p-2 text-start">{a.label}</th><td>{a.currency_code}</td><td><bdi>{a.amount}</bdi></td><td><bdi>{a.yer_per_unit}</bdi></td><td><bdi>{money(a.amount_yer)}</bdi></td></tr>)}</tbody></table></div>{o.decision_note&&<p>ملاحظة القرار: {o.decision_note}</p>}{o.revocation_note&&<p>سبب إلغاء الاعتماد: {o.revocation_note}</p>}
 {enabled&&preview&&!preview.opening_posted&&access.role==='owner'&&(o.status==='draft'||o.status==='approved')&&<details><summary className="cursor-pointer font-bold">مراجعة القرار</summary><form action={reviewOpening} className="grid gap-2 mt-2"><input type="hidden" name="id" value={o.id}/><label>سبب القرار<Input name="note" required minLength={3} maxLength={500}/></label><label><input type="checkbox" name="confirmed" value="yes" required/> راجعت المستندات والمبالغ، وأؤكد القرار دون ترحيل القيد.</label><div className="flex gap-2 flex-wrap">{o.status==='draft'?<><SubmitButton name="decision" value="approved">اعتماد</SubmitButton><SubmitButton name="decision" value="rejected" variant="danger">رفض</SubmitButton></>:<SubmitButton name="decision" value="revoked" variant="danger">إلغاء الاعتماد</SubmitButton>}</div></form></details>}</Card>)}
 <div className="flex gap-2">{page>0&&<Button asChild variant="outline"><Link href={root+'?page='+(page-1)}>السابق</Link></Button>}{proposals?.more&&<Button asChild variant="outline"><Link href={root+'?page='+(page+1)}>التالي</Link></Button>}</div>
 {enabled&&p.new==='1'&&preview&&!preview.opening_posted&&<RouteDialog title="إعداد تسوية افتتاحية" closeHref={root}>{!accounts||!rates?<Notice error>تعذر تحميل جميع الحسابات وأسعار الصرف أو تجاوز العدد حد المسودة. لا يمكن حفظ تسوية ناقصة.</Notice>:<form action={saveOpening} className="grid gap-3"><input type="hidden" name="id" value={randomUUID()}/><input type="hidden" name="expected_stock" value={preview.inventory_value_yer}/><p>قيمة المخزون عند المعاينة: {money(preview.inventory_value_yer)} ر.ي</p><label>مرجع المستندات المثبتة<Input name="evidence" required minLength={3} maxLength={500}/></label><label>حقوق الملكية المثبتة بالريال اليمني (قد تكون سالبة)<Input name="equity" required dir="ltr" inputMode="decimal"/></label><Notice>اترك مبلغ الحساب فارغاً إذا كان رصيده صفراً. لا تستنتج رأس المال أو الدين من قيمة المخزون.</Notice>{rateLimit&&<Notice>تعرض القائمة أحدث 100 سعر لكل عملة. لا تستخدم سعراً بديلاً إذا لم تجد السعر المثبت.</Notice>}{accounts.map(a=><Card key={a.id}><input type="hidden" name="account_id" value={a.id}/><label>{a.label} ({a.currency_code})<Input name="amount" dir="ltr" inputMode="decimal" placeholder="المبلغ المثبت"/></label>{a.currency_code==='YER'?<input type="hidden" name="rate_id" value=""/>:<label>سعر الصرف التاريخي المعتمد<Select name="rate_id"><option value="">اختر السعر المثبت</option>{rates.filter(r=>r.currency_code===a.currency_code).map(r=><option key={r.id} value={r.id}>{r.region_name} — {r.yer_per_unit} ر.ي — {new Date(r.effective_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})}</option>)}</Select></label>}</Card>)}<label><input type="checkbox" name="confirmed" value="yes" required/> المبالغ مدعومة بمستندات وقد راجعت جميع الحسابات.</label><SubmitButton>حفظ المسودة للمراجعة</SubmitButton></form>}</RouteDialog>}
 </AdminShell>
}
