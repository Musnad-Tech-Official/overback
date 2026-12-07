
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
import {loadOrderOperationsReport,orderStatusLabels} from '@overback/api';
import {reportDateSchema} from '@overback/validation';
export const dynamic='force-dynamic';
const localDate=(days:number)=>new Date(Date.now()+3*3600000+days*86400000).toISOString().slice(0,10);
export default async function Reports({searchParams}:{searchParams:Promise<{from?:string;to?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_REPORTS_ENABLED!=='true')redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 const p=await searchParams,today=localDate(0),from=p.from??localDate(-6),to=p.to??today;
 const start=Date.parse(from+'T00:00:00Z'),end=Date.parse(to+'T00:00:00Z');
 const valid=reportDateSchema.safeParse(from).success&&reportDateSchema.safeParse(to).success&&Number.isFinite(start)&&Number.isFinite(end)&&from>='2000-01-01'&&to<=today&&end>=start&&end-start<=89*86400000;
 return <AdminShell title="التقارير التشغيلية" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} active="home" catalog={access.role!=='accountant'} inventory={access.role!=='accountant'} orders={access.role!=='accountant'} payments><Card className="grid gap-3"><Notice>تقرير الطلبات المنشأة خلال الفترة حسب حالتها الحالية. المبالغ إجمالية قبل الاسترداد، وليست أرباحاً أو إيرادات محاسبية. العملات منفصلة.</Notice><Form action="/reports" prefetch={false} className="grid gap-3 sm:grid-cols-3"><label>من<Input type="date" name="from" defaultValue={from} max={today} required/></label><label>إلى<Input type="date" name="to" defaultValue={to} max={today} required/></label><Button type="submit">عرض التقرير</Button></Form><Button asChild variant="outline"><Link href="/payments/trial-balance">ميزان المراجعة المحاسبي</Link></Button></Card>{!valid?<Notice error>اختر فترة صحيحة لا تتجاوز 90 يوماً ولا تتجاوز اليوم.</Notice>:<Suspense key={from+':'+to} fallback={<ModuleLoading/>}><ReportBody client={client} from={from} to={to}/></Suspense>}</AdminShell>;
}
async function ReportBody({client,from,to}:{client:Awaited<ReturnType<typeof serverAuth>>;from:string;to:string}){
 const result=await loadOrderOperationsReport(client,from,to).catch(()=>null);
 if(!result)return <Notice error>تعذر تحميل التقرير. تحقق من الاتصال والفترة.</Notice>;
 return <><Card><h2 className="font-bold">عدد الطلبات حسب الحالة والعملة</h2><strong className="text-3xl tabular-nums">{result.rows.reduce((n,r)=>n+BigInt(r.order_count),BigInt(0)).toString()}</strong></Card>{!result.rows.length?<Card>لا توجد طلبات في الفترة المحددة.</Card>:['YER','SAR','USD'].filter(c=>result.rows.some(r=>r.currency_code===c)).map(currency=><Card key={currency} className="grid gap-3"><h2 className="font-bold">الطلبات — {currency}</h2>{result.rows.filter(r=>r.currency_code===currency).map(r=><div key={r.status+':'+r.payment_method} className="grid gap-1 border-b pb-3"><strong>{orderStatusLabels[r.status]}</strong><p>{r.payment_method==='cash_on_delivery'?'دفع عند الاستلام':'تحويل يدوي'}</p><p>عدد الطلبات: <bdi>{r.order_count}</bdi></p><p>قيمة الطلبات: <bdi>{r.gross_order_value} {currency}</bdi></p></div>)}</Card>)}</>;
}
