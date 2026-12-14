import {Suspense} from 'react';
import {CompactInfo} from '../../../components/inventory-workspace';
import {displayDecimal} from '../../../lib/display-decimal';
import {EmptyState} from '../../../components/ui/empty-state';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../../components/admin-shell';
import {Button} from '../../../components/ui/button';
import {Input} from '../../../components/ui/input';
import {Select} from '../../../components/ui/select';
import {Notice} from '../../../components/ui/notice';
import {Card} from '../../../components/ui/card';
import {ModuleLoading} from '../../../components/module-loading';
import Link from '../../../components/ui/pending-link';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../lib/staff-access';
import {canManageInventory} from '../../../lib/inventory-admin';
import {adenReportDate} from '../../../lib/report-export';
import {stockReportParams,stockMovementLabels,loadStockMovementReport,type StockReportParams} from '../../../lib/stock-movement-report';
export const dynamic='force-dynamic';
const root='/inventory/movement-report';
const query=(p:StockReportParams,page=p.page)=>new URLSearchParams({from:p.from,to:p.to,kind:p.kind,page:String(page)}).toString();
export default async function MovementReport({searchParams}:{searchParams:Promise<{from?:string;to?:string;kind?:string;page?:string}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageInventory(access.role))redirect('/');
 const raw=await searchParams,today=adenReportDate(),from=raw.from??adenReportDate(-6),to=raw.to??today,kind=raw.kind??'all';
 const params=stockReportParams(new URLSearchParams({from,to,kind,page:raw.page??'0'}),today);
 return <AdminShell title="تقرير حركات المخزون" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='inventory'} inventory orders={access.role!=='inventory'} active="inventory" activeSection="movements">
 <Card className="grid gap-3"><Button asChild variant="outline"><Link href="/inventory?tab=movements">العودة إلى سجل الحركات</Link></Button><CompactInfo>الحركات الفعلية بتوقيت عدن، وليست رصيد المخزون أو الربح. قد تظهر قيم سالبة عند الصرف.</CompactInfo>
 <form action={root} method="get" className="grid gap-3 sm:grid-cols-4"><label>من<Input type="date" name="from" defaultValue={from} max={today} required/></label><label>إلى<Input type="date" name="to" defaultValue={to} max={today} required/></label><label>نوع الحركة<Select name="kind" defaultValue={kind}><option value="all">كل الحركات</option>{Object.entries(stockMovementLabels).map(([v,label])=><option value={v} key={v}>{label}</option>)}</Select></label><Button type="submit">عرض التقرير</Button></form></Card>
 {!params?<Notice error>اختر فترة صحيحة لا تتجاوز 90 يوماً ونوع حركة صالحاً.</Notice>:<Suspense key={query(params)} fallback={<ModuleLoading/>}><Body client={client} params={params}/></Suspense>}</AdminShell>;
}
async function Body({client,params}:{client:Awaited<ReturnType<typeof serverAuth>>;params:StockReportParams}){
 const result=await loadStockMovementReport(client,params).catch(()=>null);
 if(!result)return <Notice error>تعذر تحميل تقرير حركات المخزون. حدّث الصفحة وأعد المحاولة.</Notice>;
 return <Card className="grid gap-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">حركات الصفحة الحالية — {result.rows.length}</h2><Button asChild variant="outline"><a download href={root+'/export?'+query(params)}>تصدير حركات الصفحة CSV</a></Button></div><CompactInfo>التصدير لأحدث بيانات الصفحة الحالية فقط (حتى 50 حركة).</CompactInfo>
 {!result.rows.length?<EmptyState title="لا توجد حركات تطابق الفلاتر." description="جرّب تغيير نوع الحركة أو الفترة."/>:result.rows.map(r=><article key={r.id} className="staff-mobile-record grid gap-1"><strong>{r.product} / {r.variant}</strong><p><bdi>{r.sku}</bdi> · دفعة <bdi>{r.lot}</bdi></p><p>{stockMovementLabels[r.kind]} · {new Date(r.created_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})}</p><p>تغير الكمية: <bdi>{r.quantity_delta}</bdi> · تغير تكلفة المخزون: <bdi>{displayDecimal(r.value_delta_yer)} ر.ي</bdi></p><p className="break-words">{r.reason}</p></article>)}
 <div className="flex gap-2">{params.page>0&&<Button asChild variant="outline"><Link href={root+'?'+query(params,params.page-1)}>السابق</Link></Button>}{result.more&&params.page<10000&&<Button asChild variant="outline"><Link href={root+'?'+query(params,params.page+1)}>التالي</Link></Button>}</div></Card>;
}
