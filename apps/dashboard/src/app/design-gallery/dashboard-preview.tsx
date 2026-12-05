'use client';
import {useState,type ReactNode} from 'react';
import {Brand} from '../../components/brand';
import {ThemeSwitch} from '../../components/theme-switch';
import {Button} from '../../components/ui/button';
import {Input} from '../../components/ui/input';
import {Select} from '../../components/ui/select';
import {Badge} from '../../components/ui/badge';
import {Table} from '../../components/ui/table';
const icons:Record<string,ReactNode>={
 overview:<><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
 orders:<><path d="M5 7h14l1 14H4L5 7Z"/><path d="M9 8V5a3 3 0 0 1 6 0v3"/></>,
 inventory:<><path d="m12 3 9 5v9l-9 5-9-5V8Zm-9 5 9 5 9-5m-9 5v9M7.5 5.5l9 5"/></>,
 customers:<><circle cx="9" cy="7" r="3"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M17 4a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 5v2"/></>,
 sales:<><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18m-14 6h3m3 0h2"/></>,
 report:<><path d="M3 3v18h18M7 16v-5m5 5V7m5 9v-8"/></>,
 search:<><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/></>,
 back:<path d="m9 6 6 6-6 6"/>,
 menu:<path d="M4 6h16M4 12h16M4 18h16"/>,
 close:<path d="m6 6 12 12M18 6 6 18"/>
};
function I({name}:{name:string}){return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{icons[name]??icons.overview}</svg>}
type OrderState='pending'|'processing'|'delivered';
const statusLabels:Record<OrderState,string>={pending:'بانتظار التأكيد',processing:'قيد التجهيز',delivered:'تم التسليم'};
const statusTones={pending:'warning',processing:'info',delivered:'success'} as const;
const orders=[{id:'OB-1048',customer:'عميل تجريبي 01',city:'تعز',total:18500,state:'processing'},{id:'OB-1047',customer:'عميل تجريبي 02',city:'عدن',total:42000,state:'delivered'},{id:'OB-1046',customer:'عميل تجريبي 03',city:'إب',total:7500,state:'pending'},{id:'OB-1045',customer:'عميل تجريبي 04',city:'صنعاء',total:29000,state:'processing'},{id:'OB-1044',customer:'عميل تجريبي 05',city:'تعز',total:16000,state:'delivered'}] satisfies {id:string;customer:string;city:string;total:number;state:OrderState}[];
const format=(n:number)=>new Intl.NumberFormat('en-US').format(n)+' ر.ي';
const nav=[{id:'overview',title:'نظرة عامة'},{id:'orders',title:'الطلبات'},{id:'inventory',title:'المنتجات والمخزون'},{id:'customers',title:'العملاء'},{id:'sales',title:'الحسابات'},{id:'report',title:'التقارير'}] as const;
type Tab=typeof nav[number]['id'];
export function DashboardPreview({onExit}:{onExit:()=>void}){
 const [tab,setTab]=useState<Tab>('overview'),[expanded,setExpanded]=useState(false),[query,setQuery]=useState(''),[status,setStatus]=useState<'all'|OrderState>('all');
 const [period,setPeriod]=useState<'week'|'month'>('week');
 const results=orders.filter(o=>(status==='all'||o.state===status)&&[o.id,o.customer,o.city].some(v=>v.toLowerCase().includes(query.trim().toLowerCase())));
 const bars=period==='week'?[32,55,42,76,63,91,73]:[41,59,49,83,78,68,94];
 const metrics=[{title:'إجمالي المبيعات',value:period==='week'?'1,248,500':'4,820,000',unit:'ر.ي',icon:'sales'},{title:'الطلبات',value:period==='week'?'128':'482',unit:'طلب',icon:'orders'},{title:'المنتجات',value:'346',unit:'منتج',icon:'inventory'},{title:'العملاء',value:period==='week'?'92':'318',unit:'عميل',icon:'customers'}];
 const selectTab=(value:Tab)=>{setTab(value);setExpanded(false)};
 const orderTable=<div className="ob-panel"><div className="ob-panel-heading"><div><h2>آخر الطلبات</h2><p>سجل طلبات توضيحي</p></div>{tab==='overview'&&<Button variant="outline" type="button" onClick={()=>selectTab('orders')}>عرض الكل</Button>}</div><div className="ob-filters"><div className="ob-search"><I name="search"/><Input value={query} onChange={e=>setQuery(e.target.value)} aria-label="البحث في الطلبات" placeholder="رقم الطلب أو المدينة أو العميل"/></div><Select value={status} aria-label="حالة الطلب" onChange={e=>setStatus(e.target.value as typeof status)}><option value="all">جميع الحالات</option>{Object.entries(statusLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</Select></div><Table label="الطلبات التوضيحية"><thead><tr><th>رقم الطلب</th><th>العميل</th><th>المنطقة</th><th>الإجمالي</th><th>الحالة</th></tr></thead><tbody>{results.map(o=><tr key={o.id}><td><span dir="ltr" className="ob-order-id">{o.id}</span></td><td>{o.customer}</td><td>{o.city}</td><td><span className="whitespace-nowrap">{format(o.total)}</span></td><td><Badge tone={statusTones[o.state]}>{statusLabels[o.state]}</Badge></td></tr>)}</tbody></Table>{results.length===0&&<p className="ob-empty">لا توجد طلبات مطابقة لبحثك.</p>}<p className="ob-table-caption">{results.length} من {orders.length} طلبات توضيحية</p></div>;
 return <div className="ob-preview" dir="rtl">
 <aside className={'ob-side'+(expanded?' ob-open':'')}><div className="ob-side-brand"><Brand compact/><button data-slot="button" type="button" className="ob-mobile-close" aria-label="إغلاق القائمة" onClick={()=>setExpanded(false)}><I name="close"/></button></div><small className="ob-nav-label">مساحة العمل</small><nav aria-label="وحدات المعاينة">{nav.map(n=><button data-slot="button" key={n.id} type="button" aria-current={tab===n.id?'page':undefined} onClick={()=>selectTab(n.id)}><I name={n.id}/>{n.title}</button>)}</nav><div className="ob-side-bottom"><div className="ob-avatar">أ</div><div><strong>مدير المتجر</strong><small>حساب معاينة فقط</small></div></div></aside>
 {expanded&&<button data-slot="button" type="button" className="ob-scrim" aria-label="إغلاق القائمة" onClick={()=>setExpanded(false)}/>}
 <div className="ob-work"><header className="ob-top"><div className="ob-top-title"><button data-slot="button" type="button" className="ob-mobile-menu" aria-label="فتح القائمة" aria-expanded={expanded} onClick={()=>setExpanded(true)}><I name="menu"/></button><div><small>لوحة إدارة أوفر باك</small><strong>{nav.find(n=>n.id===tab)?.title}</strong></div></div><div className="ob-top-actions"><ThemeSwitch/><Button type="button" variant="ghost" onClick={onExit}><I name="back"/>المعرض</Button></div></header>
 <div className="ob-content"><div className="ob-preview-label">معاينة تصميم · جميع البيانات توضيحية ولا توجد عمليات حقيقية</div>
 {tab==='overview'?<><div className="ob-welcome"><div><h1>مرحباً بك في أوفر باك</h1><p>تابع نشاط المتجر من مكان واحد.</p></div><Select aria-label="الفترة الزمنية" value={period} onChange={e=>setPeriod(e.target.value==='month'?'month':'week')}><option value="week">آخر 7 أيام</option><option value="month">آخر 30 يوماً</option></Select></div><div className="ob-metrics">{metrics.map(m=><div className="ob-panel ob-metric" key={m.title}><div className="ob-metric-top"><span>{m.title}</span><span className="ob-metric-icon"><I name={m.icon}/></span></div><div className="ob-value"><strong dir="ltr">{m.value}</strong><small>{m.unit}</small></div></div>)}</div>
 <div className="ob-analytics"><div className="ob-panel"><div className="ob-panel-heading"><div><h2>حركة المبيعات</h2><p>تمثيل توضيحي للفترة المختارة</p></div><span className="ob-chart-key">المبيعات</span></div><div className="ob-chart" role="img" aria-label="أعمدة توضيحية لحركة المبيعات">{bars.map((value,i)=><div key={i} className="ob-bar-column"><div className="ob-bar-track"><div className="ob-bar" style={{height:value+'%'}}/></div><small>{(period==='week'?['س','ح','ن','ث','ر','خ','ج']:['1','5','10','15','20','25','30'])[i]}</small></div>)}</div></div><div className="ob-panel"><div className="ob-panel-heading"><div><h2>حالة الطلبات</h2><p>توزيع توضيحي</p></div></div>{([['delivered',72],['processing',19],['pending',9]] as const).map(([state,value])=><div key={state} className="ob-status-row"><div><span>{statusLabels[state]}</span><strong>{value}%</strong></div><div className="ob-progress"><span style={{width:value+'%'}}/></div></div>)}</div></div>{orderTable}</>:tab==='orders'?orderTable:<div className="ob-panel ob-empty"><I name={tab}/><h2>{nav.find(n=>n.id===tab)?.title}</h2><p>هذه الوحدة معروضة ضمن هيكل التصميم فقط. ستُربط بالبيانات الفعلية عند تنفيذ مرحلتها.</p><Button type="button" variant="outline" onClick={()=>selectTab('overview')}>النظرة العامة</Button></div>}</div></div></div>;
}
