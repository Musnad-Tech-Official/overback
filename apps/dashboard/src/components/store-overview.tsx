import {PageToolbar} from './page-toolbar';
import {Suspense} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {Package,Boxes,ReceiptText,Wallet,ChevronLeft,ShoppingCart,Truck,Store,ArrowLeft,ChartNoAxesCombined,Users,Headset,Settings,Image,Undo2} from 'lucide-react';
import {loadOrderOperationsReport,loadOrders,loadInventoryMonitor,loadCustomerReturns,orderStatusLabels} from '@overback/api';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from './ui/card';
import {Skeleton} from './ui/skeleton';
import {Button} from './ui/button';
import {Badge} from './ui/badge';
import Link from './ui/pending-link';
import {LaunchReadiness} from './launch-readiness';
import {reportPresets} from '../lib/report-export';
import {summarizeOrderOperations} from '../lib/order-operations-summary';
import type {StaffRole} from '../lib/staff-access';
import {OverviewControls} from './overview-controls';

const nf=new Intl.NumberFormat('ar-YE');
type Action={label:string;href:string;icon:'product'|'order'|'receipt'|'pos'|'payment'|'support'|'content'|'staff'|'settings'|'return'|'report'};
type Task={label:string;href:string;value:string;icon:Action['icon']};
const icons={product:Package,order:ShoppingCart,receipt:Truck,pos:Store,payment:Wallet,support:Headset,content:Image,staff:Users,settings:Settings,return:Undo2,report:ChartNoAxesCombined};
const features=(name:string)=>process.env[name]==='true';
const format=(v:number|null)=>v===null?'—':nf.format(v);
const formatDecimal=(v:string)=>{if(!/^\d+(?:\.\d+)?$/.test(v))return v;const [whole,fraction]=v.split('.');return nf.format(BigInt(whole!))+(fraction&&/[1-9]/.test(fraction)?'٫'+fraction.replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[Number(d)]):'')};
async function exactCount(client:SupabaseClient,table:string,filter?:(q:any)=>any):Promise<number|null>{
 try{const query=client.from(table).select('*',{count:'exact',head:true});const {count,error}=await (filter?filter(query):query);return error?null:count??null}catch{return null}
}
function Loading({label,count=1}:{label:string;count?:number}){
 return <div role="status" aria-label={label} aria-busy="true" className={count>1?'ob-overview-metrics':'grid gap-2'}>{Array.from({length:count},(_,i)=><Skeleton key={i} className="h-24 w-full rounded-xl"/>)}</div>
}
function Metric({label,value,detail,href,Icon}:{label:string;value:React.ReactNode;detail?:string;href:string;Icon:typeof Package}){
 return <Link href={href} className="block min-w-0 rounded-xl no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Card className="ob-metric admin-metric h-full transition-colors hover:border-primary/40"><div className="flex items-center justify-between gap-2"><span className="text-xs font-medium text-muted-foreground">{label}</span><span className="admin-metric-icon"><Icon aria-hidden="true" size={17}/></span></div><div className="admin-metric-value text-xl font-bold">{value}</div>{detail&&<span className="text-xs text-muted-foreground">{detail}</span>}</Card></Link>
}
export function StoreOverview({client,role,period,readiness}:{client:SupabaseClient;role:StaffRole;period?:string|string[];readiness:boolean}){
 const catalog=role==='owner'||role==='admin',inventory=catalog||role==='inventory',orders=catalog||role==='sales',finance=catalog||role==='accountant';
 const reports=finance&&features('OVERBACK_REPORTS_ENABLED'),returns=features('OVERBACK_RETURNS_ENABLED')&&(orders||inventory||finance),alerts=inventory&&features('OVERBACK_INVENTORY_ALERTS_ENABLED');
 const presets=reportPresets(),selected=presets.find(p=>p.key===period)??presets[0]!,range={from:selected.from,to:selected.to};
 const report=reports?loadOrderOperationsReport(client,range.from,range.to).then(r=>summarizeOrderOperations(r.rows)).catch(()=>null):Promise.resolve(null);
 const actions:Action[]=[...(catalog?[{label:'منتج جديد',href:'/catalog?section=products&new=1',icon:'product' as const}]:[]),...(orders&&features('OVERBACK_MANUAL_ORDERS_ENABLED')?[{label:'طلب جديد',href:'/orders/manual/new',icon:'order' as const}]:[]),...(inventory?[{label:'استلام بضاعة',href:'/inventory?tab=receipts&new=1',icon:'receipt' as const}]:[]),...(orders&&features('OVERBACK_POS_ENABLED')?[{label:'نقطة البيع',href:'/orders/pos/new',icon:'pos' as const}]:[]),...(finance?[{label:'وسائل الدفع',href:'/payments',icon:'payment' as const}]:[]),...((catalog||role==='support')&&features('OVERBACK_SUPPORT_ENABLED')?[{label:'خدمة العملاء',href:'/support',icon:'support' as const}]:[]),...(role==='content'?[{label:'إدارة المحتوى',href:'/content',icon:'content' as const}]:[]),...(role==='owner'?[{label:'الموظفون',href:'/staff',icon:'staff' as const}]:[]),...(role==='owner'&&features('OVERBACK_ACCOUNT_DELETION_REQUESTS_ENABLED')?[{label:'طلبات حذف الحسابات',href:'/account-requests',icon:'settings' as const}]:[])];
 const metricCount=Number(orders||reports)+Number(reports)+Number(inventory)+Number(catalog);
 return <div className="ob-overview">
 <PageToolbar title="ملخص المتجر" description="تابع أداء متجرك والعمليات اليومية"><OverviewControls selected={selected.key} presets={presets.map(p=>({key:p.key,label:p.label}))} actions={[]}/></PageToolbar>
 {metricCount>0&&<Suspense fallback={<Loading label="جارٍ تحميل الإحصائيات" count={metricCount}/>}><OverviewMetrics client={client} catalog={catalog} inventory={inventory} orders={orders} reports={reports} report={report} range={range}/></Suspense>}
 {(orders||finance||alerts||returns)&&<Suspense fallback={<Loading label="جارٍ تحميل المهام"/>}><Tasks client={client} orders={orders} finance={finance} alerts={alerts} returns={returns} inventory={inventory}/></Suspense>}
 {actions.length>0&&<Card className="ob-overview-card"><CardHeader><CardTitle>إجراءات سريعة</CardTitle></CardHeader><CardContent className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">{actions.map(a=>{const Icon=icons[a.icon];return <Button key={a.href} asChild variant="outline" className="h-auto min-h-11 justify-start gap-2 whitespace-normal text-start"><Link href={a.href}><Icon aria-hidden="true" className="shrink-0 text-primary"/><span>{a.label}</span></Link></Button>})}</CardContent></Card>}
 <div className="ob-overview-bottom">
 {reports&&<Suspense fallback={<Loading label="جارٍ تحميل أداء المبيعات"/>}><SalesTrend client={client} range={range} report={report}/></Suspense>}
 {orders&&<Suspense fallback={<Loading label="جارٍ تحميل آخر الطلبات"/>}><LatestOrders client={client}/></Suspense>}
 </div>
 {finance&&<div id="launch-readiness"><div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-card p-3"><span className="flex items-center gap-2 text-sm"><Settings size={18}/>جاهزية التشغيل والإعدادات</span><Button asChild size="sm" variant="ghost"><Link href={readiness?'/?period='+selected.key+'#launch-readiness':'/?period='+selected.key+'&readiness=1#launch-readiness'} scroll={false} aria-expanded={readiness}>{readiness?'إخفاء تفاصيل الجاهزية':'عرض تفاصيل الجاهزية'}<ChevronLeft/></Link></Button></div>{readiness&&<Suspense fallback={<Loading label="جارٍ التحقق من جاهزية التشغيل"/>}><LaunchReadiness client={client}/></Suspense>}</div>}
 </div>
}
type Report=ReturnType<typeof summarizeOrderOperations>;
type Range={from:string;to:string};
async function OverviewMetrics({client,catalog,inventory,orders,reports,report,range}:{client:SupabaseClient;catalog:boolean;inventory:boolean;orders:boolean;reports:boolean;report:Promise<Report|null>;range:Range}){
 const [products,stock,summary,orderCount]=await Promise.all([
 catalog?exactCount(client,'catalog_products',q=>q.is('archived_at',null)):null,
 inventory?exactCount(client,'inventory_balances'):null,
 report,
 orders&&!reports?exactCount(client,'customer_orders',q=>q.gte('created_at',range.from+'T00:00:00+03:00').lt('created_at',new Date(Date.parse(range.to+'T00:00:00+03:00')+86400000).toISOString())):null
 ]);
 const periodHref='/reports?from='+range.from+'&to='+range.to;
 const total=reports?(summary?nf.format(summary.reduce((n,r)=>n+BigInt(r.total),BigInt(0))):'—'):format(orderCount);
 return <div className="ob-overview-metrics">
 {(orders||reports)&&<Metric label="الطلبات" value={total} detail="خلال الفترة المحددة" href={reports?periodHref:'/orders'} Icon={ReceiptText}/>}
 {reports&&<Metric label="قيمة الطلبات المسلّمة" value={summary===null?'—':summary.length?summary.map(r=><div key={r.currency} className="text-sm font-bold"><bdi>{formatDecimal(r.deliveredGross)} {r.currency}</bdi></div>):'٠'} detail="إجمالي قبل الاسترداد" href={periodHref} Icon={Wallet}/>}
 {inventory&&<Metric label="أصناف المخزون" value={format(stock)} detail="الرصيد الحالي" href="/inventory?tab=balances" Icon={Boxes}/>}
 {catalog&&<Metric label="المنتجات" value={format(products)} detail="غير المؤرشفة" href="/catalog?section=products" Icon={Package}/>}
 </div>
}
async function Tasks({client,orders,finance,alerts,returns,inventory}:{client:SupabaseClient;orders:boolean;finance:boolean;alerts:boolean;returns:boolean;inventory:boolean}){
 const [pending,transfers,stock,returnRows]=await Promise.all([orders?exactCount(client,'customer_orders',q=>q.eq('status','pending_confirmation')):null,finance?exactCount(client,'order_transfers',q=>q.eq('status','submitted')):null,alerts?loadInventoryMonitor(client,'low',0,30).catch(()=>null):null,returns?loadCustomerReturns(client,0,false).catch(()=>null):null]);
 const rows:Task[]=[...(orders?[{label:'طلبات بانتظار التأكيد',href:'/orders?status=pending_confirmation',value:format(pending),icon:'order' as const}]:[]),...(finance?[{label:'تحويلات تحتاج مراجعة',href:'/payments?tab=review&status=submitted',value:format(transfers),icon:'payment' as const}]:[]),...(alerts?[{label:'تنبيهات المخزون',href:'/inventory/alerts?mode=low',value:stock?nf.format(stock.stock.length)+(stock.more?'+':''):'—',icon:'product' as const}]:[]),...(returns?[{label:'متابعة المرتجعات',href:'/returns',value:returnRows?(returnRows.more?'عرض':nf.format(returnRows.rows.filter(r=>r.status===(orders?'requested':inventory?'approved':'received')).length)):'—',icon:'return' as const}]:[])];
 return <section className="grid min-w-0 gap-2" aria-labelledby="overview-tasks-title"><div className="flex flex-wrap items-center justify-between gap-2"><h2 id="overview-tasks-title" className="text-base font-bold">تحتاج إلى إجراء</h2><p className="text-xs text-muted-foreground">المهام الحالية حسب صلاحياتك</p></div>{rows.length?<div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 xl:grid-cols-4">{rows.map(t=>{const Icon=icons[t.icon];return <Link key={t.href} href={t.href} className="block min-w-0 rounded-xl no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Card className="h-full gap-2 transition-colors hover:border-primary/40"><div className="flex items-center justify-between gap-2"><span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon aria-hidden="true" size={17}/></span><ChevronLeft aria-hidden="true" size={15} className="text-muted-foreground"/></div><div className="text-2xl font-bold tabular-nums">{t.value}</div><span className="text-sm font-medium">{t.label}</span></Card></Link>})}</div>:<Card><CardDescription>لا توجد مهام متابعة متاحة لدورك.</CardDescription></Card>}</section>
}
async function LatestOrders({client}:{client:SupabaseClient}){
 const data=await loadOrders(client,{page:0,includeReference:features('OVERBACK_ORDER_DISPLAY_ENABLED'),includeSource:features('OVERBACK_MANUAL_ORDERS_ENABLED')}).catch(()=>null);
 return <Card className="ob-overview-card"><div className="flex items-center justify-between gap-2"><CardTitle>آخر الطلبات</CardTitle><Button asChild size="sm" variant="ghost"><Link href="/orders">عرض الكل<ArrowLeft/></Link></Button></div>{!data?<CardDescription>تعذر تحميل الطلبات.</CardDescription>:!data.rows.length?<CardDescription>لا توجد طلبات حتى الآن.</CardDescription>:data.rows.slice(0,4).map(o=><Link key={o.id} href={'/orders?order='+o.id} className="ob-task-row"><ReceiptText size={17}/><span className="flex-1"><strong className="text-sm">طلب {o.order_number?'OB-'+o.order_number:o.id.slice(0,8)}</strong><small className="block text-muted-foreground">{new Date(o.created_at).toLocaleDateString('ar-YE',{timeZone:'Asia/Aden'})}</small></span><Badge variant="secondary">{orderStatusLabels[o.status]}</Badge><ChevronLeft size={15}/></Link>)}</Card>
}
async function SalesTrend({client,range,report}:{client:SupabaseClient;range:Range;report:Promise<Report|null>}){
 // Group by day via the existing authorized aggregate RPC. At most seven independent queries.
 const end=Date.parse(range.to+'T00:00:00Z'),start=end-6*86400000;
 const days=Array.from({length:Math.round((end-start)/86400000)+1},(_,i)=>new Date(start+i*86400000).toISOString().slice(0,10));
 const result=await Promise.all(days.map(day=>range.from===day&&range.to===day?report:loadOrderOperationsReport(client,day,day).then(r=>summarizeOrderOperations(r.rows)).catch(()=>null)));
 const failed=result.some(r=>r===null),currencies=[...new Set(result.flatMap(r=>(r??[]).map(v=>v.currency)))];
 return <Card className="ob-overview-card"><CardHeader><CardTitle>أداء المبيعات</CardTitle><CardDescription>قيمة الطلبات المسلّمة حسب يوم الإنشاء، قبل الاسترداد. آخر 7 أيام حتى نهاية الفترة المختارة.</CardDescription></CardHeader>{failed?<CardDescription>تعذر تحميل بيانات المخطط.</CardDescription>:!currencies.length?<CardDescription>لا توجد بيانات في الفترة المحددة.</CardDescription>:currencies.map(currency=>{
 const values=result.map(r=>Number(r?.find(v=>v.currency===currency)?.deliveredGross??'0')),max=Math.max(1,...values),points=values.map((v,i)=>[days.length===1?160:16+i*288/(days.length-1),92-v/max*72]);
 return <div key={currency} className="grid gap-1"><div className="flex justify-between text-xs text-muted-foreground"><span>{currency}</span><bdi>{formatDecimal(String(Math.max(...values)))}</bdi></div><svg viewBox="0 0 320 105" className="w-full" role="img" aria-label={'مخطط قيمة الطلبات المسلمة '+currency+': '+days.map((d,i)=>d+' '+values[i]).join('، ')}><path d="M16 20H304 M16 56H304 M16 92H304" stroke="var(--border)" fill="none"/>{points.length>1&&<><polygon points={points.map(p=>p.join(',')).join(' ')+' 304,92 16,92'} fill="var(--brand)" opacity=".08"/><polyline points={points.map(p=>p.join(',')).join(' ')} stroke="var(--brand)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" fill="none"/></>}{points.map((p,i)=><circle key={i} cx={p[0]} cy={p[1]} r="3" fill="var(--brand)"><title>{days[i]}: {values[i]} {currency}</title></circle>)}</svg><div className="flex justify-between text-xs text-muted-foreground"><span>{days[0]?.slice(5)}</span><span>{days.at(-1)?.slice(5)}</span></div></div>
 })}</Card>
}
