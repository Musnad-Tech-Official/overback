import {confirmationTask} from '../lib/order-confirmation';
import {PageToolbar} from './page-toolbar';
import {Suspense} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {Package,Boxes,ReceiptText,Wallet,ChevronLeft,ShoppingCart,Truck,Store,ArrowLeft,ChartNoAxesCombined,Users,Headset,Settings,Image,Undo2} from 'lucide-react';
import {loadRecentOrderSummaries,loadInventoryMonitor,loadCustomerReturns,orderStatusLabels} from '@overback/api';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from './ui/card';
import {Skeleton} from './ui/skeleton';
import {Button} from './ui/button';
import {Badge} from './ui/badge';
import Link from './ui/pending-link';
import {LaunchReadiness} from './launch-readiness';
import {reportPresets} from '../lib/report-export';
import {loadStoreOverview,formatDecimal, type StoreOverviewData} from '../lib/store-overview';
import {SalesTrend} from './sales-trend';
import type {StaffRole} from '../lib/staff-access';
import {OverviewControls} from './overview-controls';

const nf=new Intl.NumberFormat('ar-YE');
type Action={label:string;href:string;icon:'product'|'order'|'receipt'|'pos'|'payment'|'support'|'content'|'staff'|'settings'|'return'|'report'};
type Task={label:string;href:string;value:string;icon:Action['icon']};
const icons={product:Package,order:ShoppingCart,receipt:Truck,pos:Store,payment:Wallet,support:Headset,content:Image,staff:Users,settings:Settings,return:Undo2,report:ChartNoAxesCombined};
const features=(name:string)=>process.env[name]==='true';
const format=(v:number|null)=>v===null?'—':nf.format(v);
type CountTable = 'catalog_products' | 'inventory_balances' | 'customer_orders' | 'order_transfers';
function countQuery(client: SupabaseClient, table: CountTable) {
 return client.from(table).select('*', {count: 'exact', head: true});
}
type CountQuery = ReturnType<typeof countQuery>;
async function exactCount(client:SupabaseClient,table:CountTable,filter?:(q:CountQuery)=>CountQuery):Promise<number|null>{
 try{const query=countQuery(client, table);const {count,error}=await (filter?filter(query):query);return error?null:count??null}catch{return null}
}
function Loading({label,count=1}:{label:string;count?:number}){
 return <div role="status" aria-label={label} aria-busy="true" className={count>1?'ob-overview-metrics':'grid gap-2'}>{Array.from({length:count},(_,i)=><Skeleton key={i} className="h-24 w-full rounded-xl"/>)}</div>
}
function Metric({label,value,detail,href,Icon}:{label:string;value:React.ReactNode;detail?:string;href:string;Icon:typeof Package}){
 return <Link href={href} className="grid min-w-0 content-start gap-1 rounded-md px-3 py-2.5 no-underline hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><div className="flex items-center gap-1.5"><Icon aria-hidden="true" size={15} className="shrink-0 text-primary"/><span className="text-xs font-medium text-muted-foreground">{label}</span></div><div className="admin-metric-value text-xl font-bold tabular-nums [overflow-wrap:anywhere]">{value}</div>{detail&&<span className="text-xs text-muted-foreground">{detail}</span>}</Link>
}
export function StoreOverview({client,role,period,readiness}:{client:SupabaseClient;role:StaffRole;period?:string|string[];readiness:boolean}){
 const catalog=role==='owner'||role==='admin',inventory=catalog||role==='inventory',orders=catalog||role==='sales',finance=catalog||role==='accountant';
 const reports=finance&&features('OVERBACK_REPORTS_ENABLED'),returns=features('OVERBACK_RETURNS_ENABLED')&&(orders||inventory||finance),alerts=inventory&&features('OVERBACK_INVENTORY_ALERTS_ENABLED');
 const presets=reportPresets(),selected=presets.find(p=>p.key===period)??presets[0]!,range={from:selected.from,to:selected.to};
 const report=reports?loadStoreOverview(client,range.from,range.to).catch(()=>null):Promise.resolve(null);
 const actions:Action[]=[...(reports?[{label:'الأرباح والتكاليف',href:'/reports?from='+range.from+'&to='+range.to,icon:'report' as const}]:[]),...(catalog?[{label:'منتج جديد',href:'/catalog?section=products&new=1',icon:'product' as const}]:[]),...(orders&&features('OVERBACK_MANUAL_ORDERS_ENABLED')?[{label:'طلب جديد',href:'/orders/manual/new',icon:'order' as const}]:[]),...(inventory?[{label:'استلام بضاعة',href:'/inventory?tab=receipts&new=1',icon:'receipt' as const}]:[]),...(orders&&features('OVERBACK_POS_ENABLED')?[{label:'نقطة البيع',href:'/orders/pos/new',icon:'pos' as const}]:[]),...(finance?[{label:'وسائل الدفع',href:'/payments',icon:'payment' as const}]:[]),...((catalog||role==='support')&&features('OVERBACK_SUPPORT_ENABLED')?[{label:'خدمة العملاء',href:'/support',icon:'support' as const}]:[]),...(role==='content'?[{label:'إدارة المحتوى',href:'/content',icon:'content' as const}]:[]),...(role==='owner'?[{label:'الموظفون',href:'/staff',icon:'staff' as const}]:[]),...(role==='owner'&&features('OVERBACK_ACCOUNT_DELETION_REQUESTS_ENABLED')?[{label:'طلبات حذف الحسابات',href:'/account-requests',icon:'settings' as const}]:[])];
 const metricCount=Number(orders||reports)+Number(reports)+Number(inventory)+Number(catalog);
 return <div className="ob-overview">
 <PageToolbar title="ملخص المتجر"><OverviewControls selected={selected.key} presets={presets.map(p=>({key:p.key,label:p.label}))}/></PageToolbar>
 {(orders||finance||alerts||returns)&&<Suspense fallback={<Loading label="جارٍ تحميل المهام"/>}><Tasks client={client} orders={orders} finance={finance} alerts={alerts} returns={returns} inventory={inventory}/></Suspense>}
 {metricCount>0&&<Suspense fallback={<Loading label="جارٍ تحميل الإحصائيات" count={metricCount}/>}><OverviewMetrics client={client} catalog={catalog} inventory={inventory} orders={orders} reports={reports} report={report} range={range}/></Suspense>}
 {actions.length>0&&<Card className="ob-overview-card"><CardHeader><CardTitle>إجراءات سريعة</CardTitle></CardHeader><CardContent className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">{actions.map(a=>{const Icon=icons[a.icon];return <Button key={a.href} asChild variant="ghost" className="h-auto min-h-11 justify-start gap-2 whitespace-normal text-start"><Link href={a.href}><Icon aria-hidden="true" className="shrink-0 text-primary"/><span>{a.label}</span></Link></Button>})}</CardContent></Card>}
 <div className="ob-overview-bottom">
 {reports&&<Suspense fallback={<Loading label="جارٍ تحميل أداء المبيعات"/>}><SalesTrend report={report}/></Suspense>}
 {orders&&<Suspense fallback={<Loading label="جارٍ تحميل آخر الطلبات"/>}><LatestOrders client={client}/></Suspense>}
 </div>
 {finance&&<div id="launch-readiness"><div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-card p-3"><span className="flex items-center gap-2 text-sm"><Settings size={18}/>جاهزية التشغيل والإعدادات</span><Button asChild size="sm" variant="ghost"><Link href={readiness?'/?period='+selected.key+'#launch-readiness':'/?period='+selected.key+'&readiness=1#launch-readiness'} scroll={false} aria-expanded={readiness}>{readiness?'إخفاء تفاصيل الجاهزية':'عرض تفاصيل الجاهزية'}<ChevronLeft/></Link></Button></div>{readiness&&<Suspense fallback={<Loading label="جارٍ التحقق من جاهزية التشغيل"/>}><LaunchReadiness client={client}/></Suspense>}</div>}
 </div>
}
type Report=StoreOverviewData;
type Range={from:string;to:string};
async function OverviewMetrics({client,catalog,inventory,orders,reports,report,range}:{client:SupabaseClient;catalog:boolean;inventory:boolean;orders:boolean;reports:boolean;report:Promise<Report|null>;range:Range}){
 const [products,stock,overview,orderCount]=await Promise.all([
 catalog?exactCount(client,'catalog_products',q=>q.is('archived_at',null)):null,
 inventory?exactCount(client,'inventory_balances'):null,
 report,
 orders&&!reports?exactCount(client,'customer_orders',q=>q.gte('created_at',range.from+'T00:00:00+03:00').lt('created_at',new Date(Date.parse(range.to+'T00:00:00+03:00')+86400000).toISOString())):null
 ]);
 const summary=overview?.summary??null;
 const periodHref='/reports?from='+range.from+'&to='+range.to;
 const total=reports?(summary?nf.format(summary.reduce((n,r)=>n+BigInt(r.total),BigInt(0))):'—'):format(orderCount);
 return <Card className="!p-1 !gap-0"><div className="ob-overview-metrics !gap-1">
 {(orders||reports)&&<Metric label="الطلبات" value={total} detail="خلال الفترة المحددة" href={reports?periodHref:'/orders'} Icon={ReceiptText}/>}
 {reports&&<Metric label="قيمة الطلبات المسلّمة" value={summary===null?'—':summary.length?summary.map(r=><div key={r.currency} className="text-sm font-bold"><bdi>{formatDecimal(r.deliveredGross)} {r.currency}</bdi></div>):'٠'} detail="إجمالي قبل الاسترداد" href={periodHref} Icon={Wallet}/>}
 {inventory&&<Metric label="أصناف المخزون" value={format(stock)} detail="الرصيد الحالي" href="/inventory?tab=balances" Icon={Boxes}/>}
 {catalog&&<Metric label="المنتجات" value={format(products)} detail="غير المؤرشفة" href="/catalog?section=products" Icon={Package}/>}
 </div></Card>
}
async function Tasks({client,orders,finance,alerts,returns,inventory}:{client:SupabaseClient;orders:boolean;finance:boolean;alerts:boolean;returns:boolean;inventory:boolean}){
 const [pending,transfers,stock,returnRows]=await Promise.all([orders?confirmationTask(client).catch(()=>null):null,finance?exactCount(client,'order_transfers',q=>q.eq('status','submitted')):null,alerts?loadInventoryMonitor(client,'low',0,30).catch(()=>null):null,returns?loadCustomerReturns(client,0,false).catch(()=>null):null]);
 const rows:Task[]=[...(orders?[{label:pending?.status==='confirmable'?'طلبات جاهزة للتأكيد':'طلبات بانتظار التأكيد',href:'/orders?status='+(pending?.status??'pending_confirmation'),value:format(pending?.count??null),icon:'order' as const}]:[]),...(finance?[{label:'تحويلات تحتاج مراجعة',href:'/payments?tab=review&status=submitted',value:format(transfers),icon:'payment' as const}]:[]),...(alerts?[{label:'تنبيهات المخزون',href:'/inventory/alerts?mode=low',value:stock?nf.format(stock.stock.length)+(stock.more?'+':''):'—',icon:'product' as const}]:[]),...(returns?[{label:'متابعة المرتجعات',href:'/returns',value:returnRows?(returnRows.more?'عرض السجل':nf.format(returnRows.rows.filter(r=>(orders&&r.status==='requested')||(inventory&&r.status==='approved')||(finance&&r.status==='received')).length)):'—',icon:'return' as const}]:[])];
 return <Card className="ob-overview-card"><section aria-labelledby="overview-tasks-title" className="min-w-0"><h2 id="overview-tasks-title" className="mb-1 text-base font-bold">تحتاج إلى إجراء</h2>{rows.length?<div>{rows.map(t=>{const Icon=icons[t.icon];return <Link key={t.href} href={t.href} className="ob-task-row"><Icon aria-hidden="true" size={17} className="!text-primary"/><span className="min-w-0 flex-1 text-sm">{t.label}</span><strong className="shrink-0 text-sm tabular-nums">{t.value}</strong><ChevronLeft aria-hidden="true" size={15}/></Link>})}</div>:<CardDescription>لا توجد مهام متابعة متاحة لدورك.</CardDescription>}</section></Card>
}
async function LatestOrders({client}:{client:SupabaseClient}){
 const data=await loadRecentOrderSummaries(client,features('OVERBACK_ORDER_DISPLAY_ENABLED')).catch(()=>null);
 return <Card className="ob-overview-card"><div className="flex items-center justify-between gap-2"><CardTitle>آخر الطلبات</CardTitle><Button asChild size="sm" variant="ghost"><Link href="/orders">عرض الكل<ArrowLeft/></Link></Button></div>{!data?<CardDescription>تعذر تحميل الطلبات.</CardDescription>:!data.length?<CardDescription>لا توجد طلبات حتى الآن.</CardDescription>:data.map(o=><Link key={o.id} href={'/orders?order='+o.id} className="ob-task-row"><ReceiptText size={17}/><span className="flex-1"><strong className="text-sm">طلب {o.order_number?'OB-'+o.order_number:o.id.slice(0,8)}</strong><small className="block text-muted-foreground">{new Date(o.created_at).toLocaleDateString('ar-YE',{timeZone:'Asia/Aden'})}</small></span><Badge variant="secondary">{orderStatusLabels[o.status]}</Badge><ChevronLeft size={15}/></Link>)}</Card>
}
