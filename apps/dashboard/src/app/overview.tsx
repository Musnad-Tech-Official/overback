import Link from 'next/link'
import type {SupabaseClient} from '@supabase/supabase-js'
import {loadOrders,loadPeriodFinanceReport,loadRecentOrderSummaries,orderStatusLabels} from '@overback/api'
import {ledgerDisplay} from '@overback/validation'
import {ArrowLeft,ChartNoAxesCombined,ChevronLeft,Clock3,Package,PackageOpen,Plus,ReceiptText,Search,ShoppingBag,Truck,Wallet} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Card} from '@/components/ui/card'
import {Input} from '@/components/ui/input'
import {reportPresets} from '@/lib/report-export'
import {loadStoreOverview,type StoreOverviewData} from '@/lib/store-overview'
import {periodResult} from '@/lib/period-result'
import {Header} from './desk'
import s from './desk.module.css'

const formatDecimal=(v:string)=>v.replace(/\.00$/,'').replace(/\B(?=(\d{3})+(?!\d))/g,',')
const currency:Record<string,string>={YER:'ر.ي',SAR:'ر.س',USD:'دولار'}
const weekday=new Intl.DateTimeFormat('ar-YE',{weekday:'short',timeZone:'Asia/Aden'})
const date=new Intl.DateTimeFormat('ar-YE',{day:'numeric',month:'short',timeZone:'Asia/Aden'})
const reference=()=>process.env.OVERBACK_ORDER_DISPLAY_ENABLED==='true'
function Trend({charts}:{charts:StoreOverviewData['charts']}){
 if(!charts)return <p>تعذر تحميل الرسم البياني.</p>
 return charts.map(({currency:code,points})=>{
  const line=points.map(({x,y},i)=>(i?'L':'M')+x+' '+y).join(' ')
  return <div key={code} className="mt-3">
   <small>المبيعات المسلّمة · {currency[code]}</small>
   <svg viewBox="8 6 304 94" className={s.chart} role="img" aria-label={'حركة المبيعات '+code}>
    <defs><linearGradient id={'fill'+code} x2="0" y2="1"><stop stopColor="currentColor" stopOpacity=".22"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/></linearGradient></defs>
    {[20,44,68,92].map(y=><path key={y} d={'M16 '+y+' h288'} stroke="var(--border)" strokeDasharray="3 3"/>)}
    <path d={line+' L304 92H16Z'} fill={'url(#fill'+code+')'}/>
    <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
    {points.map(p=><circle key={p.day} cx={p.x} cy={p.y} r="3" fill="var(--surface)" stroke="currentColor" strokeWidth="1.5"><title>{p.day+' · '+p.value+' '+code}</title></circle>)}
   </svg>
   <div className={s.days} dir="ltr">{points.map(p=><span key={p.day}>{weekday.format(new Date(p.day))}<bdi>{formatDecimal(p.value)}</bdi></span>)}</div>
  </div>
 })
}
export async function Overview({db,period}:{db:SupabaseClient;period:string}){
 const ranges=reportPresets().slice(0,2)
 const range=ranges.find(x=>x.key===period)??ranges[1]!
 const reports=process.env.OVERBACK_REPORTS_ENABLED==='true'
 const [report,finance,recent,pending,dispatch,drafts]=await Promise.all([
  reports?loadStoreOverview(db,range.from,range.to).catch(()=>null):null,
  reports?loadPeriodFinanceReport(db,range.from,range.to).catch(()=>null):null,
  loadRecentOrderSummaries(db,reference()).catch(()=>null),
  db.from('customer_orders').select('id',{count:'exact',head:true}).eq('status','pending_confirmation'),
  db.from('customer_orders').select('id',{count:'exact',head:true}).eq('status','ready_for_dispatch'),
  db.from('catalog_products').select('id',{count:'exact',head:true}).is('archived_at',null).eq('active',false)
 ])
 const result=finance?.balanced?periodResult(finance.accounts):null
 const money=(n?:bigint)=>n===undefined?'—':<><bdi dir="ltr">{ledgerDisplay(n)}</bdi> <small>ر.ي</small></>
 const totals=report?.summary
 const stats=[
  ['المبيعات',ChartNoAxesCombined,!totals?'—':!totals.length?'0':totals.map(r=><div key={r.currency}><bdi>{formatDecimal(r.deliveredGross)}</bdi> <small>{currency[r.currency]}</small></div>)],
  ['صافي الربح',Wallet,money(result?.net)],
  ['المصروفات',ReceiptText,money(result?.otherExpenses)],
  ['الطلبات',ShoppingBag,totals?totals.reduce((n,r)=>n+BigInt(r.total),BigInt(0)).toString():'—']
 ] as const
 const tasks=[
  ['بانتظار التأكيد',Clock3,pending.count,'/?view=orders&filter=pending_confirmation'],
  ['جاهزة للشحن',Truck,dispatch.count,'/?view=orders&filter=ready_for_dispatch'],
  ['أصناف غير منشورة',PackageOpen,drafts.count,'/manage?pick=1']
 ] as const
 return <>
  <Header title="نظرة عامة"><Button asChild><Link href="/manage?new=1"><Plus/>إضافة صنف</Link></Button></Header>
  <div className={s.stack}>
   <nav className="flex gap-2" aria-label="فترة الملخص">{ranges.map(r=><Button asChild size="sm" variant={r===range?'default':'outline'} key={r.key}><Link aria-current={r===range?'date':undefined} href={'/?period='+r.key}>{r.label}</Link></Button>)}</nav>
   <div className={s.metrics}>{stats.map(([title,Icon,value])=><Card key={title} className={s.panel} data-metric={title}><div className={s.between}><small>{title}</small><i className={s.bubble}><Icon size={17}/></i></div><strong>{value}</strong></Card>)}</div>
   {(!result||!report)&&<p role="status">{reports?'بعض بيانات التقرير غير متاحة.':'التقارير غير مفعّلة.'}</p>}
   <div className={s.pair}>
    <Card className={s.panel}><div className={s.between}><h2>حركة المبيعات</h2><small>آخر 7 أيام</small></div>
     {report?.charts?.length===0?<p className="my-auto py-9 text-center">لا توجد طلبات خلال آخر 7 أيام.</p>:<Trend charts={report?.charts??null}/>}
    </Card>
    <Card className={s.panel}><h2>مهام اليوم</h2>
     {tasks.map(([label,Icon,count,href])=><Link className={s.row} href={href} key={label}><i className={s.bubble}><Icon size={18}/></i><div>{label}</div><b>{count??'—'}</b><ChevronLeft size={16}/></Link>)}
    </Card>
   </div>
   <Card className={s.panel}>
    <div className={s.between}><h2>آخر الطلبات</h2><Button asChild variant="link" size="sm"><Link href="/?view=orders">عرض الكل<ArrowLeft/></Link></Button></div>
    {!recent?<p>تعذر تحميل الطلبات.</p>:!recent.length?<p>لا توجد طلبات حتى الآن.</p>:recent.map(o=><Link key={o.id} href={'/?view=orders&order='+o.id} className={s.row}><i className={s.bubble}><ShoppingBag size={18}/></i><div><bdi>طلب {o.order_number?'OB-'+o.order_number:o.id.slice(0,8)}</bdi><small>{date.format(new Date(o.created_at))}</small></div><span className={s.chip+' '+s.muted}>{orderStatusLabels[o.status]}</span><ChevronLeft size={16}/></Link>)}
   </Card>
  </div>
 </>
}

export async function Orders({db,query,page,focus,filter}:{db:SupabaseClient;query:string;page:string;focus:string;filter:string}){
 const index=/^\d{1,4}$/.test(page)?Number(page):0
 const status=filter==='pending_confirmation'||filter==='ready_for_dispatch'?filter:undefined
 const data=await loadOrders(db,{page:index,status,orderId:focus||undefined,staffSearch:query,includeReference:reference()}).catch(()=>null)
 const href=(n:number)=>'/?'+new URLSearchParams({view:'orders',page:String(n),q:query,filter:status??''})
 return <>
  <Header title={status?orderStatusLabels[status]:'الطلبات'}>{(status||focus||query)&&<Button asChild variant="outline"><Link href="/?view=orders">كل الطلبات</Link></Button>}</Header>
  <Card className={s.panel}>
   <form action="/" className="!flex !gap-2"><input type="hidden" name="view" value="orders"/>
    <Input key={query} defaultValue={query} name="q" placeholder="اسم المستلم أو رقم الهاتف أو الطلب" aria-label="بحث في الطلبات" maxLength={80}/><Button aria-label="بحث"><Search/></Button>
   </form>
   <div className={s.list}>
    {!data?<p role="alert">تعذر تحميل الطلبات.</p>:!data.rows.length?<p className="py-6">لا توجد طلبات.</p>:data.rows.map(o=>{
     const a=o.address_snapshot
     return <details key={o.id} open={focus===o.id}>
      <summary className={s.row}><i className={s.bubble}><Package size={18}/></i><div><b>{a.recipient}</b><small><bdi>طلب {o.order_number?'OB-'+o.order_number:o.id.slice(0,8)}</bdi> · {date.format(new Date(o.created_at))}</small></div><span className={s.chip+' '+s.muted}>{orderStatusLabels[o.status]}</span><ChevronLeft size={16}/></summary>
      <div className="grid gap-2 pb-5 break-words">
       <bdi dir="ltr" className="text-right">{a.phone}</bdi>
       <p>{[a.region_name,a.area_name,a.details].filter(Boolean).join(' · ')}</p>
       {o.customer_order_lines.map(line=><div className={s.between} key={line.variant_id}><span>{line.product_name} · {line.variant_name}</span><b>× {line.quantity}</b></div>)}
       <div className={s.between}><span>{o.payment_method==='cash_on_delivery'?'عند الاستلام':'تحويل'}</span><b>{o.quote.total_display} {currency[o.currency_code]}</b></div>
      </div>
     </details>
    })}
   </div>
   <div className={s.between}>{index>0&&<Link href={href(index-1)}>السابق</Link>}{data?.more&&<Link href={href(index+1)}>التالي</Link>}</div>
  </Card>
 </>
}
