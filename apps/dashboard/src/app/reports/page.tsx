
import Form from 'next/form';
import {Suspense} from 'react';
import {redirect} from 'next/navigation';
import Link from '../../components/ui/pending-link';
import {AdminShell} from '../../components/admin-shell';
import {ModuleLoading} from '../../components/module-loading';
import {Card} from '../../components/ui/card';
import {Input} from '../../components/ui/input';
import {Button} from '../../components/ui/button';
import {Notice} from '../../components/ui/notice';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../lib/staff-access';
import {loadOrderOperationsReport,loadPeriodFinanceReport,orderStatusLabels} from '@overback/api';
import {ledgerMicros,ledgerDisplay} from '@overback/validation';
export const dynamic='force-dynamic';
import {summarizeOrderOperations} from '../../lib/order-operations-summary';
import {adenReportDate as localDate,validReportRange} from '../../lib/report-export';
export default async function Reports({searchParams}:{searchParams:Promise<{from?:string;to?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_REPORTS_ENABLED!=='true')redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 const p=await searchParams,today=localDate(0),from=p.from??localDate(-6),to=p.to??today;
 const valid=validReportRange(from,to,today);
 return <AdminShell title="التقارير التشغيلية" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} active="home" catalog={access.role!=='accountant'} inventory={access.role!=='accountant'} orders={access.role!=='accountant'} payments><Card className="grid gap-3"><Notice>تقرير الطلبات المنشأة خلال الفترة حسب حالتها الحالية. المبالغ إجمالية قبل الاسترداد، وليست أرباحاً أو إيرادات محاسبية. العملات منفصلة.</Notice><Form action="/reports" prefetch={false} className="grid gap-3 sm:grid-cols-3"><label>من<Input type="date" name="from" defaultValue={from} max={today} required/></label><label>إلى<Input type="date" name="to" defaultValue={to} max={today} required/></label><Button type="submit">عرض التقرير</Button></Form><nav aria-label="فترات التقارير السريعة" className="flex flex-wrap gap-2">{[[0,"اليوم"],[-6,"آخر 7 أيام"],[-29,"آخر 30 يوماً"]].map(([offset,label])=><Button key={String(offset)} asChild variant="outline"><Link href={"/reports?from="+localDate(Number(offset))+"&to="+today}>{label}</Link></Button>)}</nav><Button asChild variant="outline"><Link href="/payments/trial-balance">ميزان المراجعة المحاسبي</Link></Button></Card>{!valid?<Notice error>اختر فترة صحيحة لا تتجاوز 90 يوماً ولا تتجاوز اليوم.</Notice>:<Suspense key={from+':'+to} fallback={<ModuleLoading/>}><ReportBody client={client} from={from} to={to}/></Suspense>}{valid&&<Suspense key={'finance:'+from+':'+to} fallback={<ModuleLoading/>}><FinanceBody client={client} from={from} to={to}/></Suspense>}</AdminShell>;
}
async function ReportBody({client,from,to}:{client:Awaited<ReturnType<typeof serverAuth>>;from:string;to:string}){
 const result=await loadOrderOperationsReport(client,from,to).catch(()=>null);
 if(!result)return <Notice error>تعذر تحميل التقرير. تحقق من الاتصال والفترة.</Notice>;
 let summary:ReturnType<typeof summarizeOrderOperations>;try{summary=summarizeOrderOperations(result.rows)}catch{return <Notice error>بيانات التقرير غير متسقة. لا تعتمد النتائج.</Notice>}
 return <><Card><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">عدد الطلبات حسب الحالة والعملة</h2><Button asChild variant="outline"><a href={'/reports/export?kind=orders&from='+from+'&to='+to} download>تصدير الطلبات CSV</a></Button></div><strong className="text-3xl tabular-nums">{result.rows.reduce((n,r)=>n+BigInt(r.order_count),BigInt(0)).toString()}</strong></Card>{summary.length>0&&<Card className="grid gap-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">ملخص الطلبات حسب العملة</h2><Button asChild variant="outline"><a href={'/reports/export?kind=order-summary&from='+from+'&to='+to} download>تصدير ملخص الطلبات CSV</a></Button></div><Notice>القيم تشمل رسوم التوصيل قبل الاسترداد. المسلّم لا يعني بالضرورة محصّلاً، والملغى ليس إيراداً.</Notice>{summary.map(r=><section key={r.currency} aria-label={'ملخص '+r.currency} className="grid gap-2 border-b pb-3"><h3 className="font-bold">{r.currency}</h3><p>إجمالي الطلبات: <bdi>{r.total}</bdi> · المسلّمة: <bdi>{r.delivered}</bdi> · الملغاة: <bdi>{r.cancelled}</bdi> · الحالات الأخرى: <bdi>{r.other}</bdi></p><p>الدفع عند الاستلام: <bdi>{r.cod}</bdi> · التحويل اليدوي: <bdi>{r.transfer}</bdi></p><p>إجمالي القيمة: <bdi>{r.gross} {r.currency}</bdi></p><p>قيمة الطلبات المسلّمة: <bdi>{r.deliveredGross} {r.currency}</bdi></p><p>قيمة الطلبات الملغاة: <bdi>{r.cancelledGross} {r.currency}</bdi></p></section>)}</Card>}{!result.rows.length?<Card>لا توجد طلبات في الفترة المحددة.</Card>:['YER','SAR','USD'].filter(c=>result.rows.some(r=>r.currency_code===c)).map(currency=><Card key={currency} className="grid gap-3"><h2 className="font-bold">الطلبات — {currency}</h2>{result.rows.filter(r=>r.currency_code===currency).map(r=><div key={r.status+':'+r.payment_method} className="grid gap-1 border-b pb-3"><strong>{orderStatusLabels[r.status]}</strong><p>{r.payment_method==='cash_on_delivery'?'دفع عند الاستلام':'تحويل يدوي'}</p><p>عدد الطلبات: <bdi>{r.order_count}</bdi></p><p>قيمة الطلبات: <bdi>{r.gross_order_value} {currency}</bdi></p></div>)}</Card>)}</>;
}

async function FinanceBody({client,from,to}:{client:Awaited<ReturnType<typeof serverAuth>>;from:string;to:string}){
 const result=await loadPeriodFinanceReport(client,from,to).catch(()=>null);
 if(!result)return <Notice error>تعذر تحميل التقرير المالي للفترة.</Notice>;
 if(!result.balanced)return <Notice error>القيود غير متوازنة. لا تعتمد التقرير قبل المراجعة.</Notice>;
 const revenue=result.accounts.filter(a=>a.class==='revenue').reduce((s,a)=>s-ledgerMicros(a.balance_yer),BigInt(0));
 const expense=result.accounts.filter(a=>a.class==='expense').reduce((s,a)=>s+ledgerMicros(a.balance_yer),BigInt(0));
 return <><Card className="grid gap-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">القيود المالية للفترة — ريال يمني</h2><Button asChild variant="outline"><a href={'/reports/export?kind=finance&from='+from+'&to='+to} download>تصدير التقرير المالي CSV</a></Button></div><Notice>يشمل القيود المرحلة في تاريخ العمل المحدد فقط، مع قيود العكس. لا يمثل التدفق النقدي أو الأرباح النهائية المعتمدة.</Notice>{result.journal_count==='0'?<Notice>لا توجد قيود في الفترة.</Notice>:<p>عدد القيود: <bdi>{result.journal_count}</bdi> · متوازنة</p>}<div className="grid gap-3 sm:grid-cols-3">{[['صافي الإيرادات المرحلة',revenue],['صافي المصروفات المرحلة',expense],['الفرق المحاسبي للفترة',revenue-expense]].map(([label,v])=><div key={String(label)} className="staff-mobile-record"><p>{String(label)}</p><strong className="text-xl tabular-nums"><bdi>{ledgerDisplay(v as bigint)} ر.ي</bdi></strong></div>)}</div></Card><Card className="grid gap-3"><h2 className="font-bold">حركة الحسابات خلال الفترة</h2>{result.accounts.filter(a=>ledgerMicros(a.debit_yer)!==BigInt(0)||ledgerMicros(a.credit_yer)!==BigInt(0)).map(a=><div key={a.code} className="grid gap-1 border-b pb-3"><strong>{a.name_ar} · <bdi>{a.code}</bdi></strong><p>مدين: <bdi>{ledgerDisplay(ledgerMicros(a.debit_yer))}</bdi> · دائن: <bdi>{ledgerDisplay(ledgerMicros(a.credit_yer))}</bdi></p><p>صافي الحركة: <bdi>{ledgerDisplay(ledgerMicros(a.balance_yer))}</bdi></p></div>)}</Card></>;
}
