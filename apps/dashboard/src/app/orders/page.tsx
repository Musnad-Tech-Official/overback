import {Checkbox} from '../../components/ui/checkbox';
import {PageToolbar} from '../../components/page-toolbar';
import {EmptyState} from '../../components/ui/empty-state';
import {Badge} from '../../components/ui/badge';
import {Plus, Search, RotateCcw} from 'lucide-react';
import Form from 'next/form';
import {Suspense} from 'react';
import {ModuleLoading} from '../../components/module-loading';
import Link from '../../components/ui/pending-link';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../components/admin-shell';
import {Button} from '../../components/ui/button';
import {Card} from '../../components/ui/card';
import {Input} from '../../components/ui/input';
import {RecordPicker} from '../../components/ui/record-picker';
import {Notice} from '../../components/ui/notice';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../lib/staff-access';
import {codOrderStatusSchema,idSchema} from '@overback/validation';
import {loadOrders,orderStatusLabels,listCouriers,loadAssignments,loadOrderTransferStates} from '@overback/api';
import {updateOrder,updatePreparation} from './actions';
export const dynamic='force-dynamic';
export default async function OrdersPage({searchParams}:{searchParams:Promise<{status?:string;page?:string;result?:string;order?:string;q?:string}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','sales'].includes(access.role))redirect('/');
 return <AdminShell title="إدارة الطلبات" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='sales'} inventory={access.role!=='sales'} orders active="orders"><Suspense key={JSON.stringify(await searchParams)} fallback={<ModuleLoading/>}><ModuleBody client={client} searchParams={searchParams} canReviewPayment={access.role==='owner'||access.role==='admin'} canOpenDispatch={access.role==='owner'||access.role==='admin'}/></Suspense></AdminShell>;
}
async function ModuleBody({client,searchParams,canReviewPayment,canOpenDispatch}:{client:Awaited<ReturnType<typeof serverAuth>>;searchParams:Parameters<typeof OrdersPage>[0]['searchParams'];canReviewPayment:boolean;canOpenDispatch:boolean}){
 const p=await searchParams,s=codOrderStatusSchema.safeParse(p.status),status=s.success?s.data:undefined,page=/^\d{1,5}$/.test(p.page??'')?Math.min(10000,Number(p.page)):0;
 const manualEnabled=process.env.OVERBACK_MANUAL_ORDERS_ENABLED==='true',selected=idSchema.safeParse(p.order),term=typeof p.q==='string'?p.q.trim().slice(0,80):'';
 let data:Awaited<ReturnType<typeof loadOrders>>|null=null;
 try{if(p.order&&!selected.success)data={rows:[],more:false};else data=await loadOrders(client,{page,status,includeSource:manualEnabled,includeReference:process.env.OVERBACK_ORDER_DISPLAY_ENABLED==='true',orderId:selected.success?selected.data:undefined,staffSearch:term||undefined})}catch{}
 // All secondary lookups depend only on the order page, not on each other.
 const transferIds=data?.rows.filter(o=>o.payment_method==='manual_transfer').map(o=>o.id)??[];
 const preparationIds=data?.rows.filter(o=>['preparing','ready_for_dispatch'].includes(o.status)).map(o=>o.id)??[];
 const [transferStates,preparation]=await Promise.all([
  canReviewPayment&&transferIds.length?loadOrderTransferStates(client,transferIds).catch(()=>null):Promise.resolve(null),
  preparationIds.length?Promise.all([listCouriers(client),loadAssignments(client,preparationIds)]).catch(()=>null):Promise.resolve(null),
 ]);
 const paymentState=(id:string)=>transferStates?.find(t=>t.order_id===id)?.status;
 const canConfirm=(o:NonNullable<typeof data>['rows'][number])=>o.payment_method==='cash_on_delivery'||!canReviewPayment||paymentState(o.id)==='verified';
 const couriers=preparation?.[0]??[],assignments=preparation?.[1]??[];
 const preparationAvailable=!preparationIds.length||preparation!==null;
 const href=(n:number)=>'/orders?page='+n+(status?'&status='+status:'')+(selected.success?'&order='+selected.data:'')+(term?'&q='+encodeURIComponent(term):'');

 return <>
 <PageToolbar title="قائمة الطلبات" description="تابع الطلبات وحالة التجهيز والتوصيل."><Button asChild size="sm" variant="outline"><Link href="/orders/pos">نقاط البيع</Link></Button>{process.env.OVERBACK_RETURNS_ENABLED==='true'&&<Button asChild size="sm" variant="outline"><Link href="/returns">المرتجعات</Link></Button>}{manualEnabled&&<Button asChild size="sm"><Link href="/orders/manual/new"><Plus aria-hidden="true"/>إنشاء طلب يدوي</Link></Button>}{selected.success&&<Button asChild size="sm" variant="outline"><Link href="/orders">عرض جميع الطلبات</Link></Button>}</PageToolbar>
 <Card className="!gap-3"><Form action="/orders" prefetch={false} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"><label>البحث في الطلبات<Input name="q" defaultValue={term} placeholder="اسم المستلم، الهاتف أو رقم الطلب" maxLength={80}/></label>{status&&<input type="hidden" name="status" value={status}/>}<Button type="submit" variant="outline"><Search aria-hidden="true"/>بحث عن طلب</Button></Form>{p.order&&!selected.success&&<Notice error>تعذر فتح الطلب المحدد. ابحث عنه بالاسم أو رقم الطلب.</Notice>}</Card>
 <nav className="module-tabs" aria-label="حالة الطلب"><Button asChild variant={!status?'default':'outline'}><Link href={'/orders'+(term?'?q='+encodeURIComponent(term):'')}>الكل</Link></Button>{Object.entries(orderStatusLabels).map(([value,label])=><Button key={value} asChild variant={status===value?'default':'outline'}><Link href={'/orders?status='+value+(term?'&q='+encodeURIComponent(term):'')}>{label}</Link></Button>)}</nav>
 {p.result==='saved'?<Notice>تم تحديث الطلب.</Notice>:p.result==='payment_pending'?<Notice error>لا يمكن تأكيد الطلب قبل اعتماد التحويل من قسم المدفوعات.</Notice>:p.result==='transfer_review'?<Notice error>يجب مراجعة التحويل قبل إلغاء الطلب.</Notice>:p.result==='state_changed'?<Notice error>تغيرت حالة الطلب؛ راجع الحالة الحالية.</Notice>:p.result==='courier_unavailable'?<Notice error>المندوب المحدد لم يعد متاحاً. اختر مندوباً نشطاً آخر.</Notice>:p.result==='failed'||p.result==='invalid'?<Notice error>تعذر تحديث الطلب. تحقق من الحالة والصلاحيات.</Notice>:null}
 {!data?<Card className="grid gap-2"><Notice error>تعذر تحميل الطلبات.</Notice><Button asChild variant="outline" size="sm" className="w-fit"><Link href={href(page)}><RotateCcw aria-hidden="true"/>إعادة المحاولة</Link></Button></Card>:data.rows.length===0?<EmptyState title="لا توجد طلبات في هذه الصفحة." description={term||status?'جرّب تغيير البحث أو حالة الطلب.':'ستظهر الطلبات الجديدة هنا.'} action={term||status?<Button asChild variant="outline" size="sm"><Link href="/orders">مسح التصفية</Link></Button>:undefined}/>:data.rows.map(o=><Card key={o.id} className="operation-card grid gap-3"><details className="group" open={selected.success&&selected.data===o.id?true:undefined}><summary className="operation-summary list-none"><div><h2 className="font-bold">طلب {(o.order_number?'OB-'+o.order_number:o.id.slice(0,8))}</h2>{o.customer_id===null&&<span className="text-sm">{o.source==='phone'?'طلب هاتف':o.source==='whatsapp'?'طلب واتساب':'طلب يدوي'}</span>}<p className="text-sm">{new Date(o.created_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})}</p></div><Badge tone={o.status==='delivered'?'success':o.status==='pending_confirmation'?'warning':'neutral'}>{orderStatusLabels[o.status]}</Badge><strong>{o.quote.total_display} {o.currency_code}</strong><span className="text-[var(--brand)] text-sm">عرض التفاصيل ▾</span></summary><div className="grid gap-4 border-t border-[var(--border)] mt-4 pt-4">
 {process.env.OVERBACK_RETURNS_ENABLED==='true'&&o.status==='delivered'&&<Button asChild variant="outline"><Link href={'/returns?new=1&order='+o.id}>طلب إرجاع المنتجات</Link></Button>}<div className="grid gap-2 sm:grid-cols-2"><div><p>المستلم: {o.address_snapshot.recipient}</p><p>الهاتف: <bdi>{o.address_snapshot.phone}</bdi></p><p>{o.address_snapshot.region_name} · {o.address_snapshot.area_name}</p><p>{o.address_snapshot.details}</p></div><div><p>{o.payment_method==='cash_on_delivery'?'الدفع عند الاستلام':'تحويل يدوي — المراجعة من المدفوعات'}</p>{manualEnabled&&process.env.OVERBACK_MANUAL_TRANSFERS_ENABLED==='true'&&o.customer_id===null&&o.payment_method==='manual_transfer'&&o.status==='pending_confirmation'&&<Button asChild variant="outline"><Link href={'/orders/manual/receipt/'+o.id}>إرفاق لقطة إيصال الدفع</Link></Button>}<p>المنتجات: {o.quote.products_display} {o.currency_code}</p><p>التوصيل: {o.quote.delivery_display} {o.currency_code}</p><p className="font-bold">الإجمالي: {o.quote.total_display} {o.currency_code}</p><p>الإجمالي الأساسي: {o.quote.total_yer} ر.ي</p></div></div>
 <div className="grid gap-2">{o.customer_order_lines.map(l=><div key={l.variant_id} className="flex flex-wrap justify-between gap-2"><span>{l.product_name} · {l.variant_name} ({l.sku})</span><span>{l.quantity} × {o.quote.lines.find(x=>x.variant_id===l.variant_id)?.unit_display??'—'} {o.currency_code}</span></div>)}</div>
 {o.payment_method==='manual_transfer'&&o.status==='pending_confirmation'&&<Card className="grid gap-2"><strong>حالة الدفع</strong><Notice>{!canReviewPayment?'يجب أن يعتمد قسم المدفوعات التحويل قبل تأكيد الطلب.':paymentState(o.id)==='awaiting_proof'?'بانتظار إرسال العميل الإيصال للمراجعة.':paymentState(o.id)==='submitted'?'الإيصال مرسل؛ يجب اعتماد التحويل أولاً.':paymentState(o.id)==='verified'?'تم اعتماد التحويل؛ يمكنك تأكيد الطلب.':paymentState(o.id)==='rejected'?'تم رفض التحويل.':'تعذر قراءة حالة التحويل؛ حدّث الصفحة.'}</Notice>{canReviewPayment&&<Button asChild variant="outline"><Link href={'/payments?tab=review&order='+o.id}>مراجعة تحويل هذا الطلب</Link></Button>}</Card>}
 {((o.status==='pending_confirmation'&&canConfirm(o))||(o.status==='confirmed'&&o.payment_method==='cash_on_delivery'))&&<form action={updateOrder} className="grid gap-2"><input type="hidden" name="order_id" value={o.id}/><label className="operation-check"><Checkbox name="confirmed" value="yes" required/>راجعت بيانات الطلب وأؤكد العملية</label><div className="operation-actions">{o.status==='pending_confirmation'&&<Button type="submit" name="action" value="confirm">تأكيد الطلب</Button>}{o.payment_method==='cash_on_delivery'&&<Button type="submit" name="action" value="cancel" variant="outline">إلغاء الطلب</Button>}</div></form>}
 {['confirmed','preparing','ready_for_dispatch'].includes(o.status)&&<>
 {o.status!=='ready_for_dispatch'&&<form action={updatePreparation} className="grid gap-2"><input type="hidden" name="order_id" value={o.id}/><input type="hidden" name="action" value={o.status==='confirmed'?'prepare':'ready'}/><label className="operation-check"><Checkbox name="confirmed" value="yes" required/> أؤكد حالة التجهيز</label><Button type="submit">{o.status==='confirmed'?'بدء التجهيز':'جاهز للشحن'}</Button></form>}
 {o.status!=='confirmed'&&!preparationAvailable&&<Notice error>تعذر تحميل بيانات المندوبين. حدّث الصفحة قبل التعيين.</Notice>}{o.status!=='confirmed'&&preparationAvailable&&<form action={updatePreparation} className="grid gap-2"><input type="hidden" name="order_id" value={o.id}/><input type="hidden" name="action" value="assign"/><p>المندوب الحالي: {couriers.find(c=>c.user_id===assignments.find(a=>a.order_id===o.id)?.courier_id)?.label??(assignments.some(a=>a.order_id===o.id)?'مندوب غير متاح':'لم يُعيّن')}</p>{couriers.length?<><RecordPicker name="courier_id" label="اختيار المندوب" options={couriers.map(c=>({value:c.user_id,label:c.label}))} initial={assignments.find(a=>a.order_id===o.id)?.courier_id??''}/><label className="operation-check"><Checkbox name="confirmed" value="yes" required/> أؤكد التعيين</label><Button type="submit">حفظ التعيين</Button></>:<Notice>أضف مندوباً من إدارة الموظفين أولاً.</Notice>}</form>}
 {o.status==='ready_for_dispatch'&&<><Notice>{process.env.OVERBACK_DISPATCH_TEST_ENABLED==='true'?'تسليم البضاعة للمندوب وتسجيل خروجها يتمان من قسم المخزون.':'الشحن الفعلي غير مفعّل حالياً.'}</Notice>{canOpenDispatch&&<Button asChild variant="outline"><Link href="/inventory/dispatch?status=ready_for_dispatch">فتح قائمة تسليم الطلبات</Link></Button>}</>}</>}
 </div></details></Card>)}
 <div className="operation-pagination">{page>0&&<Button asChild variant="outline"><Link href={href(page-1)}>السابق</Link></Button>}{data?.more&&<Button asChild variant="outline"><Link href={href(page+1)}>التالي</Link></Button>}</div>
 </>;
}
