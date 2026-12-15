import {ResponsiveRecords} from '../../../components/responsive-records';
import {ArrowRight,Download} from 'lucide-react';
import {PageToolbar} from '../../../components/page-toolbar';
import {PagePagination} from '../../../components/page-pagination';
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
import {Card,CardHeader,CardTitle,CardDescription} from '../../../components/ui/card';
import {Badge} from '../../../components/ui/badge';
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
 <PageToolbar title="تقرير حركات المخزون" description="حدد الفترة ونوع الحركة لعرض التقرير."><Button asChild size="sm" variant="outline"><Link href="/inventory?tab=movements"><ArrowRight aria-hidden="true"/>العودة إلى سجل الحركات</Link></Button></PageToolbar><Card className="grid gap-3"><CompactInfo>الحركات الفعلية بتوقيت عدن، وليست رصيد المخزون أو الربح. قد تظهر قيم سالبة عند الصرف.</CompactInfo>
 <nav aria-label="فترات التقرير" className="flex flex-wrap gap-2">{[{label:'اليوم',days:0},{label:'آخر 7 أيام',days:-6},{label:'آخر 30 يومًا',days:-29}].map(period=><Button key={period.days} asChild size="sm" variant={from===adenReportDate(period.days)&&to===today?'secondary':'outline'}><Link href={root+'?'+new URLSearchParams({from:adenReportDate(period.days),to:today,kind}).toString()}>{period.label}</Link></Button>)}</nav><form action={root} method="get" className="grid gap-3 sm:grid-cols-4 sm:items-end"><label>من<Input type="date" name="from" defaultValue={from} max={today} required/></label><label>إلى<Input type="date" name="to" defaultValue={to} max={today} required/></label><label>نوع الحركة<Select name="kind" defaultValue={kind}><option value="all">كل الحركات</option>{Object.entries(stockMovementLabels).map(([v,label])=><option value={v} key={v}>{label}</option>)}</Select></label><Button type="submit">عرض التقرير</Button></form></Card>
 {!params?<Notice error>اختر فترة صحيحة لا تتجاوز 90 يوماً ونوع حركة صالحاً.</Notice>:<Suspense key={query(params)} fallback={<ModuleLoading/>}><Body client={client} params={params}/></Suspense>}</AdminShell>;
}
async function Body({client,params}:{client:Awaited<ReturnType<typeof serverAuth>>;params:StockReportParams}){
 const result=await loadStockMovementReport(client,params).catch(()=>null);
 if(!result)return <Notice error>تعذر تحميل تقرير حركات المخزون. حدّث الصفحة وأعد المحاولة.</Notice>;
 const incoming=result.rows.filter(r=>BigInt(r.quantity_delta)>BigInt(0)).length,outgoing=result.rows.filter(r=>BigInt(r.quantity_delta)<BigInt(0)).length;
 return <Card className="grid gap-3"><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{[['حركات الصفحة',result.rows.length],['حركات زيادة الكمية',incoming],['حركات نقص الكمية',outgoing]].map(([label,value])=><Card key={String(label)}><CardHeader><CardDescription>{label}</CardDescription><CardTitle className="text-xl tabular-nums">{value}</CardTitle></CardHeader></Card>)}</div><PageToolbar title={'حركات الصفحة الحالية — '+result.rows.length}><Button asChild size="sm" variant="outline"><a download href={root+'/export?'+query(params)}><Download aria-hidden="true"/>تصدير حركات الصفحة CSV</a></Button></PageToolbar><CompactInfo>التصدير لأحدث بيانات الصفحة الحالية فقط (حتى 50 حركة).</CompactInfo>
 {!result.rows.length?<EmptyState title="لا توجد حركات تطابق الفلاتر." description="جرّب تغيير نوع الحركة أو الفترة."/>:<ResponsiveRecords label="حركات المخزون" titleLabel="المنتج والخيار" columns={['الدفعة','نوع الحركة','تاريخ الحركة','تغير الكمية','تغير التكلفة (ر.ي)','السبب']} rows={result.rows.map(r=>({id:r.id,title:r.product+' / '+r.variant,subtitle:<bdi>{r.sku}</bdi>,fields:[{label:'الدفعة',value:<bdi>{r.lot}</bdi>},{label:'نوع الحركة',value:stockMovementLabels[r.kind]},{label:'تاريخ الحركة',value:new Date(r.created_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})},{label:'تغير الكمية',value:<Badge tone={BigInt(r.quantity_delta)>BigInt(0)?'success':BigInt(r.quantity_delta)<BigInt(0)?'warning':'neutral'}><bdi>{BigInt(r.quantity_delta)>BigInt(0)?'+':''}{r.quantity_delta}</bdi></Badge>},{label:'تغير التكلفة (ر.ي)',value:<bdi>{displayDecimal(r.value_delta_yer)}</bdi>},{label:'السبب',value:r.reason}]}))}/>}

 <PagePagination page={params.page} previousHref={params.page>0?root+'?'+query(params,params.page-1):undefined} nextHref={result.more&&params.page<10000?root+'?'+query(params,params.page+1):undefined}/></Card>;
}
