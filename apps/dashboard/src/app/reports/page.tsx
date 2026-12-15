
import Form from 'next/form';
import {Suspense} from 'react';
import {redirect} from 'next/navigation';
import Link from '../../components/ui/pending-link';
import {AdminShell} from '../../components/admin-shell';
import {ModuleLoading} from '../../components/module-loading';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from '../../components/ui/card';
import {PageToolbar} from '../../components/page-toolbar';
import {ResponsiveRecords} from '../../components/responsive-records';
import {EmptyState} from '../../components/ui/empty-state';
import {Download,CalendarDays} from 'lucide-react';
import {Input} from '../../components/ui/input';
import {Button} from '../../components/ui/button';
import {Notice} from '../../components/ui/notice';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../lib/staff-access';
import {loadOrderOperationsReport,loadPeriodFinanceReport,orderStatusLabels} from '@overback/api';
import {ledgerMicros,ledgerDisplay} from '@overback/validation';
export const dynamic='force-dynamic';
import {summarizeOrderOperations} from '../../lib/order-operations-summary';
import {adenReportDate as localDate,validReportRange,reportPresets} from '../../lib/report-export';
export default async function Reports({searchParams}:{searchParams:Promise<{from?:string;to?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_REPORTS_ENABLED!=='true')redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 const p=await searchParams,now=Date.now(),today=localDate(0,now),from=p.from??localDate(-6,now),to=p.to??today;
 const valid=validReportRange(from,to,today);
 return <AdminShell title="التقارير التشغيلية" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} active="home" catalog={access.role!=='accountant'} inventory={access.role!=='accountant'} orders={access.role!=='accountant'} payments><PageToolbar title="التقارير" description="تقارير الطلبات والقيود المالية بحسب الفترة."><Button asChild variant="outline" size="sm"><Link href="/payments/trial-balance">ميزان المراجعة</Link></Button></PageToolbar><Card className="grid gap-3"><CardHeader><CardTitle className="flex items-center gap-2"><CalendarDays className="size-5" aria-hidden="true"/>فترة التقرير</CardTitle><CardDescription>التواريخ بحسب توقيت اليمن.</CardDescription></CardHeader><Notice>تقرير الطلبات المنشأة خلال الفترة حسب حالتها الحالية. المبالغ إجمالية قبل الاسترداد، وليست أرباحاً أو إيرادات محاسبية. العملات منفصلة.</Notice><nav aria-label="فترات التقرير السريعة" className="flex flex-wrap gap-2">{reportPresets(now).map(r=><Button key={r.key} asChild variant={from===r.from&&to===r.to?"default":"outline"}><Link href={"/reports?from="+r.from+"&to="+r.to}>{r.label}</Link></Button>)}</nav><Form action="/reports" prefetch={false} className="grid gap-3 sm:grid-cols-3 sm:items-end"><label>من<Input type="date" name="from" defaultValue={from} max={today} required/></label><label>إلى<Input type="date" name="to" defaultValue={to} max={today} required/></label><Button type="submit">عرض التقرير</Button></Form></Card>{!valid?<Notice error>اختر فترة صحيحة لا تتجاوز 90 يوماً ولا تتجاوز اليوم.</Notice>:<Suspense key={from+':'+to} fallback={<ModuleLoading/>}><ReportBody client={client} from={from} to={to}/></Suspense>}{valid&&<Suspense key={'finance:'+from+':'+to} fallback={<ModuleLoading/>}><FinanceBody client={client} from={from} to={to}/></Suspense>}</AdminShell>;
}
async function ReportBody({client,from,to}:{client:Awaited<ReturnType<typeof serverAuth>>;from:string;to:string}){
 const result=await loadOrderOperationsReport(client,from,to).catch(()=>null);
 if(!result)return <Notice error>تعذر تحميل التقرير. تحقق من الاتصال والفترة.</Notice>;
 let summary:ReturnType<typeof summarizeOrderOperations>;try{summary=summarizeOrderOperations(result.rows)}catch{return <Notice error>بيانات التقرير غير متسقة. لا تعتمد النتائج.</Notice>}
 return <><Card><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">عدد الطلبات حسب الحالة والعملة</h2><Button asChild variant="outline"><a href={'/reports/export?kind=orders&from='+from+'&to='+to} download><Download aria-hidden="true"/>تصدير الطلبات CSV</a></Button></div><strong className="text-3xl tabular-nums">{result.rows.reduce((n,r)=>n+BigInt(r.order_count),BigInt(0)).toString()}</strong></Card>{summary.length>0&&<Card className="grid gap-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">ملخص الطلبات حسب العملة</h2><Button asChild variant="outline"><a href={'/reports/export?kind=order-summary&from='+from+'&to='+to} download><Download aria-hidden="true"/>تصدير ملخص الطلبات CSV</a></Button></div><Notice>القيم تشمل رسوم التوصيل قبل الاسترداد. المسلّم لا يعني بالضرورة محصّلاً، والملغى ليس إيراداً.</Notice><div className="grid gap-3 lg:grid-cols-3">{summary.map(r=><Card key={r.currency}><CardHeader><CardDescription>إجمالي قيمة الطلبات · {r.currency}</CardDescription><CardTitle className="text-xl tabular-nums"><bdi>{r.gross} {r.currency}</bdi></CardTitle></CardHeader><CardContent className="grid gap-2 text-sm">{[['الطلبات',r.total],['المسلّمة',r.delivered],['الملغاة',r.cancelled],['الحالات الأخرى',r.other],['عند الاستلام',r.cod],['تحويل يدوي',r.transfer],['قيمة المسلّمة',r.deliveredGross+' '+r.currency],['قيمة الملغاة',r.cancelledGross+' '+r.currency]].map(([label,value])=><div key={label} className="flex justify-between gap-2"><span className="text-muted-foreground">{label}</span><bdi>{value}</bdi></div>)}</CardContent></Card>)}</div></Card>}{!result.rows.length?<EmptyState title="لا توجد طلبات في الفترة المحددة." description="اختر فترة أخرى."/>:['YER','SAR','USD'].filter(c=>result.rows.some(r=>r.currency_code===c)).map(currency=><Card key={currency} className="grid gap-3"><h2 className="font-bold">الطلبات — {currency}</h2><ResponsiveRecords label={'الطلبات — '+currency} titleLabel="الحالة" columns={['طريقة الدفع','العدد','القيمة']} rows={result.rows.filter(r=>r.currency_code===currency).map(r=>({id:r.status+':'+r.payment_method,title:orderStatusLabels[r.status],fields:[{label:'طريقة الدفع',value:r.payment_method==='cash_on_delivery'?'دفع عند الاستلام':'تحويل يدوي'},{label:'العدد',value:<bdi>{r.order_count}</bdi>},{label:'القيمة',value:<bdi>{r.gross_order_value} {currency}</bdi>}]}))}/></Card>)}</>;
}

async function FinanceBody({client,from,to}:{client:Awaited<ReturnType<typeof serverAuth>>;from:string;to:string}){
 const result=await loadPeriodFinanceReport(client,from,to).catch(()=>null);
 if(!result)return <Notice error>تعذر تحميل التقرير المالي للفترة.</Notice>;
 if(!result.balanced)return <Notice error>القيود غير متوازنة. لا تعتمد التقرير قبل المراجعة.</Notice>;
 const revenue=result.accounts.filter(a=>a.class==='revenue').reduce((s,a)=>s-ledgerMicros(a.balance_yer),BigInt(0));
 const expense=result.accounts.filter(a=>a.class==='expense').reduce((s,a)=>s+ledgerMicros(a.balance_yer),BigInt(0));
 return <><Card className="grid gap-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">القيود المالية للفترة — ريال يمني</h2><Button asChild variant="outline"><a href={'/reports/export?kind=finance&from='+from+'&to='+to} download><Download aria-hidden="true"/>تصدير التقرير المالي CSV</a></Button></div><Notice>يشمل القيود المرحلة في تاريخ العمل المحدد فقط، مع قيود العكس. لا يمثل التدفق النقدي أو الأرباح النهائية المعتمدة.</Notice>{result.journal_count==='0'?<Notice>لا توجد قيود في الفترة.</Notice>:<p>عدد القيود: <bdi>{result.journal_count}</bdi> · متوازنة</p>}<div className="grid gap-3 sm:grid-cols-3">{[['صافي الإيرادات المرحلة',revenue],['صافي المصروفات المرحلة',expense],['الفرق المحاسبي للفترة',revenue-expense]].map(([label,v])=><Card key={String(label)}><CardHeader><CardDescription>{String(label)}</CardDescription><CardTitle className="text-xl tabular-nums"><bdi>{ledgerDisplay(v as bigint)} ر.ي</bdi></CardTitle></CardHeader></Card>)}</div></Card><Card className="grid gap-3"><h2 className="font-bold">حركة الحسابات خلال الفترة</h2><ResponsiveRecords label="حركة الحسابات" titleLabel="الحساب" columns={['مدين (ر.ي)','دائن (ر.ي)','صافي الحركة (ر.ي)']} rows={result.accounts.filter(a=>ledgerMicros(a.debit_yer)!==BigInt(0)||ledgerMicros(a.credit_yer)!==BigInt(0)).map(a=>({id:a.code,title:a.name_ar,subtitle:<bdi>{a.code}</bdi>,fields:[{label:'مدين (ر.ي)',value:<bdi>{ledgerDisplay(ledgerMicros(a.debit_yer))}</bdi>},{label:'دائن (ر.ي)',value:<bdi>{ledgerDisplay(ledgerMicros(a.credit_yer))}</bdi>},{label:'صافي الحركة (ر.ي)',value:<bdi>{ledgerDisplay(ledgerMicros(a.balance_yer))}</bdi>}]}))}/></Card></>;
}
