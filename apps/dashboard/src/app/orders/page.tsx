import {loadStaffOrders,salesConfirmation,transferDecision} from '../../lib/order-confirmation';
import {PagePagination} from '../../components/page-pagination';
import {Checkbox} from '../../components/ui/checkbox';
import {PageToolbar} from '../../components/page-toolbar';
import {CatalogFilter} from '../../components/catalog-filter';
import {EmptyState} from '../../components/ui/empty-state';
import {Badge} from '../../components/ui/badge';
import {Plus, Search, RotateCcw, ArrowRight, UserRound, MapPin, Package, Wallet, CheckCircle2, Circle, CircleDot} from 'lucide-react';
import {ResponsiveRecords} from '../../components/responsive-records';
import {ConfirmMutation} from '../../components/confirm-mutation';
import {Select} from '../../components/ui/select';
import Form from 'next/form';
import {Suspense} from 'react';
import {ModuleLoading} from '../../components/module-loading';
import Link from '../../components/ui/pending-link';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../components/admin-shell';
import {Button} from '../../components/ui/button';
import {Card, CardHeader, CardTitle, CardContent} from '../../components/ui/card';
import {Input} from '../../components/ui/input';
import {RecordPicker} from '../../components/ui/record-picker';
import {Notice} from '../../components/ui/notice';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess} from '../../lib/staff-access';
import {codOrderStatusSchema,idSchema} from '@overback/validation';
import {loadOrders,orderStatusLabels,listCouriers,loadAssignments,loadOrderTransferStates} from '@overback/api';
import {updateOrder,updatePreparation} from './actions';
export const dynamic='force-dynamic';
export default async function OrdersPage({searchParams}:{searchParams:Promise<{status?:string;page?:string;result?:string;order?:string;q?:string}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','sales'].includes(access.role))redirect('/');
 const params=await searchParams;
 return <AdminShell title={idSchema.safeParse(params.order).success?"تفاصيل الطلب":"إدارة الطلبات"} role={access.role} active="orders"><Suspense key={JSON.stringify(params)} fallback={<ModuleLoading/>}><ModuleBody client={client} searchParams={searchParams} owner={access.role==='owner'} canReviewPayment={access.role==='owner'||access.role==='admin'} canOpenDispatch={access.role==='owner'||access.role==='admin'}/></Suspense></AdminShell>;
}
async function ModuleBody({client,searchParams,canReviewPayment,canOpenDispatch,owner}:{owner:boolean;client:Awaited<ReturnType<typeof serverAuth>>;searchParams:Parameters<typeof OrdersPage>[0]['searchParams'];canReviewPayment:boolean;canOpenDispatch:boolean}){
 const p=await searchParams,s=codOrderStatusSchema.safeParse(p.status),requested=p.status==='confirmable'?'confirmable':s.success?s.data:undefined,page=/^\d{1,5}$/.test(p.page??'')?Math.min(10000,Number(p.page)):0;
 const manualEnabled=process.env.OVERBACK_MANUAL_ORDERS_ENABLED==='true',selected=idSchema.safeParse(p.order),term=typeof p.q==='string'?p.q.trim().slice(0,80):'';
 let data:Awaited<ReturnType<typeof loadOrders>>|null=null;
 let status=requested;
 let pendingOnly=false;
 try{
  if(p.order&&!selected.success)data={rows:[],more:false};
  else {
   const result=await loadStaffOrders(client,{
    page:selected.success?0:page,
    status:selected.success||requested==='confirmable'?undefined:requested,
    confirmable:!selected.success&&requested==='confirmable',
    includeSource:manualEnabled,
    includeReference:process.env.OVERBACK_ORDER_DISPLAY_ENABLED==='true',
    orderId:selected.success?selected.data:undefined,
    staffSearch:selected.success?undefined:term||undefined
   });
   data=result.data;
   pendingOnly=result.pendingOnly;
   if(pendingOnly)status='pending_confirmation';
  }
 }catch{}
 // All secondary lookups depend only on the order page, not on each other.
 const transferIds=selected.success?data?.rows.filter(o=>o.payment_method==='manual_transfer'&&o.status==='pending_confirmation').map(o=>o.id)??[]:[];
 const preparationIds=selected.success?data?.rows.filter(o=>['preparing','ready_for_dispatch'].includes(o.status)).map(o=>o.id)??[]:[];
 const [eligible,transferStates,preparation]=await Promise.all([
  !canReviewPayment&&transferIds[0]?salesConfirmation(client,transferIds[0]).catch(()=>null):null,
  canReviewPayment&&transferIds.length?loadOrderTransferStates(client,transferIds).catch(()=>null):Promise.resolve(null),
  preparationIds.length?Promise.all([listCouriers(client),loadAssignments(client,preparationIds)]).catch(()=>null):Promise.resolve(null),
 ]);
 const decision=transferDecision(transferStates?.find(t=>t.order_id===transferIds[0])?.status,eligible);
 const couriers=preparation?.[0]??[],assignments=preparation?.[1]??[];
 const preparationAvailable=!preparationIds.length||preparation!==null;
 const href=(n:number)=>'/orders?page='+n+(status?'&status='+status:'')+(term?'&q='+encodeURIComponent(term):'');
 const listFields={list_status:status??'',list_page:String(page),list_q:term};
 const detailHref=(id:string)=>href(page)+'&order='+encodeURIComponent(id);
 const statusHref=(value?:string)=>'/orders?'+new URLSearchParams({...value?{status:value}:{},...term?{q:term}:{}}).toString();
 const returnsEnabled=process.env.OVERBACK_RETURNS_ENABLED==='true';
 const titleFor=(o:NonNullable<typeof data>['rows'][number])=>'طلب '+(o.order_number?'OB-'+o.order_number:o.id.slice(0,8));
 const orderBadge=(o:NonNullable<typeof data>['rows'][number])=><Badge tone={o.status==='delivered'?'success':o.status==='cancelled'?'danger':o.status==='pending_confirmation'?'warning':'neutral'}>{orderStatusLabels[o.status]}</Badge>;

 return <>
 {selected.success?<PageToolbar title="تفاصيل الطلب" description="بيانات الطلب والإجراءات المتاحة حسب حالته."><Button asChild size="sm" variant="outline"><Link href={href(page)}><ArrowRight aria-hidden="true"/>{term||status||page?'العودة لنتائج البحث':'عرض جميع الطلبات'}</Link></Button></PageToolbar>:<>
 <PageToolbar title="قائمة الطلبات"><Button asChild size="sm" variant="outline"><Link href="/orders/pos">نقاط البيع</Link></Button>{returnsEnabled&&<Button asChild size="sm" variant="outline"><Link href="/returns">المرتجعات</Link></Button>}{manualEnabled&&<Button asChild size="sm"><Link href="/orders/manual/new"><Plus aria-hidden="true"/>إنشاء طلب يدوي</Link></Button>}</PageToolbar>
 {pendingOnly&&<Notice>نعرض كل الطلبات المعلّقة لتعذّر تحديد الجاهزة للتأكيد. راجع حالة الدفع في تفاصيل الطلب.</Notice>}
 <nav aria-label="حالات الطلبات السريعة"  className="flex min-w-0 items-center gap-1 overflow-x-auto pb-1">{[{value:undefined,label:'الكل'},{value:'confirmable',label:'جاهزة للتأكيد'},{value:'pending_confirmation',label:'كل المعلّقة'},{value:'confirmed',label:'مؤكدة'},{value:'preparing',label:'قيد التجهيز'},{value:'ready_for_dispatch',label:'جاهزة للشحن'},{value:'out_for_delivery',label:'قيد التوصيل'},{value:'delivery_failed',label:'تعذّر التوصيل'},{value:'delivered',label:'مكتملة'}].map(item=><Button key={item.value??'all'} asChild size="sm" variant={status===item.value?'secondary':'ghost'} className="min-h-11 shrink-0 whitespace-nowrap"><Link href={statusHref(item.value)} aria-current={status===item.value?'page':undefined}>{item.label}</Link></Button>)}</nav>
 <div className="flex min-w-0 items-center gap-2">
  <Form action="/orders" prefetch={false} key={term} className="ob-order-search min-w-0 flex-1">
   {status&&<input type="hidden" name="status" value={status}/>}
   <label className="sr-only" htmlFor="order-search">البحث في الطلبات</label><Input id="order-search" name="q" defaultValue={term} placeholder="رقم الطلب أو الهاتف أو الاسم" maxLength={80} className="min-w-0 flex-1"/>
   <Button type="submit" variant="outline" size="icon" className="size-11 shrink-0" aria-label="بحث عن طلب" title="بحث عن طلب"><Search aria-hidden="true"/></Button>
  </Form>
  <CatalogFilter count={status?1:0}><Form action="/orders" prefetch={false} className="grid gap-3">
   {term&&<input type="hidden" name="q" value={term}/>}
   <label>حالة الطلب<Select name="status" defaultValue={status??''}><option value="">الكل</option><option value="confirmable">جاهزة للتأكيد</option>{Object.entries(orderStatusLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</Select></label>
   <Button type="submit">تطبيق الفلاتر</Button><Button asChild variant="ghost"><Link href={statusHref()}>مسح الفلاتر</Link></Button>
  </Form></CatalogFilter>
 </div>
 {p.order&&!selected.success&&<Notice error>تعذر فتح الطلب المحدد. ابحث عنه بالاسم أو رقم الطلب.</Notice>}
 {data&&data.rows.length>0&&<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground" aria-label="ملخص الصفحة الحالية"><span><strong className="text-foreground">{data.rows.length}</strong> طلب في الصفحة</span><span>بانتظار التأكيد: {data.rows.filter(o=>o.status==='pending_confirmation').length}</span><span>تم التسليم: {data.rows.filter(o=>o.status==='delivered').length}</span></div>}
 </>}
 {p.result==='saved'?<Notice>تم تحديث الطلب.</Notice>:p.result==='payment_pending'?<Notice error>لا يمكن تأكيد الطلب قبل اعتماد التحويل من قسم المدفوعات.</Notice>:p.result==='transfer_review'?<Notice error>يجب مراجعة التحويل قبل إلغاء الطلب.</Notice>:p.result==='state_changed'?<Notice error>تغيرت حالة الطلب؛ راجع الحالة الحالية.</Notice>:p.result==='courier_unavailable'?<Notice error>المندوب المحدد لم يعد متاحاً. اختر مندوباً نشطاً آخر.</Notice>:p.result==='failed'||p.result==='invalid'?<Notice error>تعذر تحديث الطلب. تحقق من الحالة والصلاحيات.</Notice>:null}
 {!data?<Card className="grid gap-2"><Notice error>تعذر تحميل الطلبات.</Notice><Button asChild variant="outline" size="sm" className="w-fit"><a href={selected.success?detailHref(selected.data):href(page)}><RotateCcw aria-hidden="true"/>إعادة المحاولة</a></Button></Card>:data.rows.length===0?<EmptyState title="لا توجد طلبات في هذه الصفحة." description={term||status?'جرّب تغيير البحث أو حالة الطلب.':'ستظهر الطلبات الجديدة هنا.'} action={term||status?<Button asChild variant="outline" size="sm"><Link href="/orders">مسح التصفية</Link></Button>:undefined}/>:!selected.success?<ResponsiveRecords label="قائمة الطلبات" titleLabel="الطلب" columns={['المستلم','الإجمالي','الدفع','الحالة']} rows={data.rows.map(o=>({id:o.id,title:titleFor(o),subtitle:new Date(o.created_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'}),fields:[{label:'المستلم',value:o.address_snapshot.recipient},{label:'الإجمالي',value:<bdi>{o.quote.total_display} {o.currency_code}</bdi>},{label:'الدفع',value:o.payment_method==='cash_on_delivery'?'عند الاستلام':'تحويل يدوي'},{label:'الحالة',value:orderBadge(o)}],detailHref:detailHref(o.id),actions:['pending_confirmation','confirmed','preparing','ready_for_dispatch','delivery_failed'].includes(o.status)||(returnsEnabled&&o.status==='delivered')?<Button asChild size="sm" variant="outline"><Link href={detailHref(o.id)+'#order-actions'}>{o.status==='confirmed'?'بدء التجهيز':o.status==='preparing'?'متابعة التجهيز':o.status==='ready_for_dispatch'?'متابعة الشحن':o.status==='delivery_failed'?'متابعة الإرجاع':o.status==='delivered'?'خيارات الإرجاع':o.payment_method==='manual_transfer'?'حالة التحويل':'مراجعة الطلب'}</Link></Button>:undefined}))}/>:data.rows.map(o=><Card key={o.id} className="grid gap-4" data-slot="order-detail"><CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2"><div><CardTitle>{titleFor(o)}</CardTitle><p className="text-xs text-muted-foreground">{new Date(o.created_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})}{o.customer_id===null?' · '+(o.source==='phone'?'طلب هاتف':o.source==='whatsapp'?'طلب واتساب':'طلب يدوي'):''}</p></div>{orderBadge(o)}</CardHeader>
 <OrderProgress status={o.status}/>
 <nav aria-label="أقسام تفاصيل الطلب" className="flex flex-wrap gap-2"><Button asChild variant="outline" size="sm"><a href="#order-products"><Package aria-hidden="true"/>المنتجات</a></Button><Button asChild variant="outline" size="sm"><a href="#order-payment"><Wallet aria-hidden="true"/>الدفع والفاتورة</a></Button><Button asChild variant="secondary" size="sm"><a href="#order-actions">إجراءات الطلب</a></Button></nav>
 <CardContent className="grid gap-4">

 <div className="grid gap-3 sm:grid-cols-2">
 <section className="ob-detail-section"><h3><UserRound aria-hidden="true"/>بيانات العميل</h3><dl><div><dt>المستلم</dt><dd>{o.address_snapshot.recipient}</dd></div><div><dt>الهاتف</dt><dd><bdi>{o.address_snapshot.phone}</bdi></dd></div></dl></section>
 <section className="ob-detail-section"><h3><MapPin aria-hidden="true"/>عنوان التوصيل</h3><p>{o.address_snapshot.region_name} · {o.address_snapshot.area_name}</p><p className="break-words">{o.address_snapshot.details}</p></section>
 </div>
 <section id="order-products" className="ob-detail-section scroll-mt-24"><h3><Package aria-hidden="true"/>المنتجات</h3><div className="grid divide-y divide-border">{o.customer_order_lines.map(l=><div key={l.variant_id} className="flex flex-wrap items-center justify-between gap-2 py-2"><div className="min-w-0"><p className="font-medium">{l.product_name}</p><p className="text-xs text-muted-foreground">{l.variant_name} · <bdi>{l.sku}</bdi></p></div><bdi>{l.quantity} × {o.quote.lines.find(x=>x.variant_id===l.variant_id)?.unit_display??'—'} {o.currency_code}</bdi></div>)}</div></section>
 <section id="order-payment" className="ob-detail-section scroll-mt-24"><h3><Wallet aria-hidden="true"/>الدفع والفاتورة</h3><p>{o.payment_method==='cash_on_delivery'?'الدفع عند الاستلام':'تحويل يدوي — المراجعة من المدفوعات'}</p><dl><div><dt>المنتجات</dt><dd><bdi>{o.quote.products_display} {o.currency_code}</bdi></dd></div><div><dt>التوصيل</dt><dd><bdi>{o.quote.delivery_display} {o.currency_code}</bdi></dd></div><div className="border-t pt-2 font-bold"><dt>الإجمالي</dt><dd className="text-xl tabular-nums"><bdi>{o.quote.total_display} {o.currency_code}</bdi></dd></div><div><dt>الإجمالي الأساسي</dt><dd><bdi>{o.quote.total_yer} ر.ي</bdi></dd></div></dl></section>
 <section id="order-actions" className="ob-detail-section scroll-mt-24"><h3>إجراءات الطلب</h3><p className="text-xs text-muted-foreground">تظهر الإجراءات بحسب الحالة والصلاحيات المتاحة.</p>
 {returnsEnabled&&o.status==='delivered'&&<Button asChild variant="outline" size="sm" className="w-fit"><Link href={'/returns?new=1&order='+o.id}>طلب إرجاع المنتجات</Link></Button>}
 {manualEnabled&&process.env.OVERBACK_MANUAL_TRANSFERS_ENABLED==='true'&&o.customer_id===null&&o.payment_method==='manual_transfer'&&o.status==='pending_confirmation'&&<Button asChild variant="outline"><Link href={'/orders/manual/receipt/'+o.id}>إرفاق لقطة إيصال الدفع</Link></Button>}
 {o.status==='delivered'&&!returnsEnabled&&<p className="text-muted-foreground">تم تسليم الطلب.</p>}
 {o.status==='delivery_failed'&&<>
  <Notice>تعذّر تسليم الطلب. تبقى البضاعة خارج المخزون حتى يستلمها مسؤول المخزن ويفحصها.</Notice>
  {canOpenDispatch&&<Button asChild variant="outline"><Link href="/inventory/dispatch?status=delivery_failed">فتح قائمة الاستلام من المندوبين</Link></Button>}
 </>}
 {o.status==='returned_to_warehouse'&&<Notice>عادت البضاعة إلى المخزن.{o.payment_method==='manual_transfer'?' راجع تسوية المبلغ مع المحاسبة.':''}</Notice>}
 {o.status==='out_for_delivery'&&<Notice>البضاعة مع المندوب. يسجّل المندوب نتيجة التسليم من حسابه.</Notice>}
 {o.status==='cancelled'&&<p className="text-muted-foreground">تم إلغاء الطلب.</p>}
 {o.payment_method==='manual_transfer'&&o.status==='pending_confirmation'&&<Card className="grid gap-2"><strong>حالة الدفع</strong><Notice>{decision.message}</Notice>{canReviewPayment&&<Button asChild variant="outline"><Link href={'/payments?tab=review&order='+o.id}>مراجعة تحويل هذا الطلب</Link></Button>}</Card>}
 {((o.status==='pending_confirmation'&&(o.payment_method==='cash_on_delivery'||decision.allowed))||(o.status==='confirmed'&&o.payment_method==='cash_on_delivery'))&&<div className="operation-actions">{o.status==='pending_confirmation'&&<ConfirmMutation label="تأكيد الطلب" title="تأكيد الطلب" description={'تأكد من صحة بيانات '+titleFor(o)+' قبل اعتماده للبدء بالتجهيز.'} action={updateOrder} fields={{...listFields,order_id:o.id,action:'confirm'}} confirmLabel="اعتماد الطلب"/>}{o.payment_method==='cash_on_delivery'&&<ConfirmMutation label="إلغاء الطلب" title="إلغاء الطلب" description={'سيتم إلغاء '+titleFor(o)+' وفق حالة الطلب وسياسة الإلغاء. راجع القرار قبل المتابعة.'} action={updateOrder} fields={{...listFields,order_id:o.id,action:'cancel'}} danger confirmLabel="تأكيد الإلغاء"/>}</div>}
 {['confirmed','preparing','ready_for_dispatch'].includes(o.status)&&<>
 {o.status!=='ready_for_dispatch'&&<ConfirmMutation label={o.status==='confirmed'?'بدء التجهيز':'جاهز للشحن'} title={o.status==='confirmed'?'بدء تجهيز الطلب':'تأكيد جاهزية الطلب'} description={o.status==='confirmed'?'سيتم نقل الطلب إلى مرحلة التجهيز.':'تأكد من تجهيز جميع المنتجات قبل إتاحتها للتسليم.'} action={updatePreparation} fields={{...listFields,order_id:o.id,action:o.status==='confirmed'?'prepare':'ready'}} confirmLabel={o.status==='confirmed'?'تأكيد بدء التجهيز':'تأكيد الجاهزية'}/>}
 {o.status!=='confirmed'&&!preparationAvailable&&<Notice error>تعذر تحميل بيانات المندوبين. حدّث الصفحة قبل التعيين.</Notice>}{o.status!=='confirmed'&&preparationAvailable&&<form action={updatePreparation} className="grid gap-2"><input type="hidden" name="order_id" value={o.id}/><input type="hidden" name="action" value="assign"/>{Object.entries(listFields).map(([name,value])=><input type="hidden" key={name} name={name} value={value}/>)}<p>المندوب الحالي: {couriers.find(c=>c.user_id===assignments.find(a=>a.order_id===o.id)?.courier_id)?.label??(assignments.some(a=>a.order_id===o.id)?'مندوب غير متاح':'لم يُعيّن')}</p>{couriers.length?<><RecordPicker name="courier_id" label="اختيار المندوب" options={couriers.map(c=>({value:c.user_id,label:c.label}))} initial={assignments.find(a=>a.order_id===o.id)?.courier_id??''}/><label className="operation-check"><Checkbox name="confirmed" value="yes" required/> أؤكد التعيين</label><Button type="submit">حفظ التعيين</Button></>:owner?<Button asChild variant="outline"><Link href="/staff?new=1&role=courier">إضافة مندوب توصيل</Link></Button>:<Notice>لا يوجد مندوب نشط. اطلب من مالك المتجر تفعيل حساب مندوب.</Notice>}</form>}
 {o.status==='ready_for_dispatch'&&<><Notice>{process.env.OVERBACK_DISPATCH_TEST_ENABLED==='true'?'تسليم البضاعة للمندوب وتسجيل خروجها يتمان من قسم المخزون.':'الشحن الفعلي غير مفعّل حالياً.'}</Notice>{canOpenDispatch&&<Button asChild variant="outline"><Link href="/inventory/dispatch?status=ready_for_dispatch">فتح قائمة تسليم الطلبات</Link></Button>}</>}</>}
 </section></CardContent></Card>)}
 {!selected.success&&<PagePagination page={page} previousHref={page>0?href(page-1):undefined} nextHref={data?.more&&page<10000?href(page+1):undefined}/>}
 </>;
}

function OrderProgress({status}:{status:string}){
 const steps=['التأكيد','التجهيز','التوصيل','التسليم'];
 const stage:Record<string,number>={pending_confirmation:0,confirmed:1,preparing:1,ready_for_dispatch:2,out_for_delivery:2,delivered:3};
 const active=stage[status];
 if(active===undefined)return null;
 return <ol aria-label="مراحل الطلب" className="grid grid-cols-4 gap-1 rounded-lg border bg-muted/30 p-3">{steps.map((label,i)=>{const done=i<active||status==='delivered',current=i===active&&status!=='delivered',Icon=done?CheckCircle2:current?CircleDot:Circle;return <li key={label} aria-current={current?'step':undefined} className="grid justify-items-center gap-1 text-center"><Icon aria-hidden="true" className={done?'size-5 text-[var(--success)]':current?'size-5 text-primary':'size-5 text-muted-foreground'}/><span className={current?'text-xs font-bold':'text-xs text-muted-foreground'}>{label}</span></li>})}</ol>;
}
