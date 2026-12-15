import {Checkbox} from '../../../components/ui/checkbox';
import {InventoryNavigation} from '../../../components/workspace-navigation';
import {EmptyState} from '../../../components/ui/empty-state';
import Link from '../../../components/ui/pending-link';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../../components/admin-shell';
import {Button} from '../../../components/ui/button';
import {Card} from '../../../components/ui/card';
import {Input} from '../../../components/ui/input';
import {Notice} from '../../../components/ui/notice';
import {SubmitButton} from '../../../components/ui/submit-button';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../lib/staff-access';
import {canManageInventory} from '../../../lib/inventory-admin';
import {dispatchStatusSchema} from '@overback/validation';
import {loadDispatchQueue,orderStatusLabels} from '@overback/api';
import {updateDispatch} from './actions';
export const dynamic='force-dynamic';
export default async function DispatchPage({searchParams}:{searchParams:Promise<{status?:string;page?:string;result?:string}>}){
 if(!hasAuthConfig())redirect('/');const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!canManageInventory(access.role))redirect('/');
 const p=await searchParams,s=dispatchStatusSchema.safeParse(p.status),status=s.success?s.data:'ready_for_dispatch',page=/^\d{1,5}$/.test(p.page??'')?Math.min(Number(p.page),10000):0,enabled=process.env.OVERBACK_DISPATCH_TEST_ENABLED==='true';
 let data:Awaited<ReturnType<typeof loadDispatchQueue>>|null=null;try{data=await loadDispatchQueue(client,status,page)}catch{}
 const href=(n:number)=>'/inventory/dispatch?status='+status+'&page='+n;
 return <AdminShell title="تسليم واستلام الطلبات" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='inventory'} inventory orders={access.role!=='inventory'} active="inventory">
 <InventoryNavigation active="dispatch"/>
 <nav className="ob-workspace-modes" aria-label="حالة الشحن">{dispatchStatusSchema.options.map(v=><Button key={v} asChild variant={v===status?'default':'outline'}><Link href={'/inventory/dispatch?status='+v}>{orderStatusLabels[v]}</Link></Button>)}</nav>
 {!enabled&&<Notice>الشحن الفعلي غير مفعّل. هذه واجهة تجهيز للاختبار بعد اكتمال التسليم والتسوية.</Notice>}
 {p.result==='saved'?<Notice>تم تسجيل حركة المخزون.</Notice>:p.result==='courier-unavailable'?<Notice error>لم يُعيّن مندوب نشط لهذا الطلب. راجع إسناد الطلب قبل الشحن.</Notice>:p.result==='state-changed'?<Notice error>تغيرت حالة الطلب أو سبق تسجيل الحركة. راجع قائمة الحالات قبل المحاولة.</Notice>:p.result==='payment-pending'?<Notice error>لم يُعتمد التحويل بعد. راجع قسم المدفوعات.</Notice>:p.result==='stock-conflict'?<Notice error>تعارضت الكمية أو الدفعة أو تخصيص المخزون. راجع حركة المخزون قبل إعادة المحاولة.</Notice>:p.result==='disabled'?<Notice error>الشحن الفعلي غير مفعّل.</Notice>:p.result?<Notice error>تعذر تأكيد حركة المخزون. راجع الحالة الحالية قبل المحاولة.</Notice>:null}
 {!data?<Notice error>تعذر تحميل قائمة الشحن. تحقق من الترحيل والاتصال.</Notice>:!data.rows.length?<EmptyState title="لا توجد طلبات في هذه الحالة." description="ستظهر الطلبات التي تصل إلى الحالة المحددة هنا."/>:data.rows.map(o=><Card key={o.order_id} className="operation-card grid gap-3"><h2 className="font-bold">طلب {o.order_id.slice(0,8)} · {orderStatusLabels[o.status]}</h2><p>المنطقة: {o.area_name}</p><p>المندوب: {o.courier_label??'لم يعين'} {o.courier_id&&!o.courier_available?'(غير متاح)':''}</p>{o.lines.map(l=><p key={l.variant_id}>{l.product_name} · {l.variant_name} · {l.sku} × {l.quantity}</p>)}
 {o.status==='ready_for_dispatch'&&<form action={updateDispatch} className="grid gap-2"><input type="hidden" name="order_id" value={o.order_id}/><input type="hidden" name="action" value="dispatch"/><label className="operation-check"><Checkbox name="confirmed" value="yes" required disabled={!enabled||!o.courier_available}/> سلمت كامل البضاعة للمندوب المعين.</label><SubmitButton disabled={!enabled||!o.courier_available}>تسجيل خروج المخزون</SubmitButton></form>}
 {o.status==='delivery_failed'&&<form action={updateDispatch} className="grid gap-2"><input type="hidden" name="order_id" value={o.order_id}/><input type="hidden" name="action" value="return"/><label>سبب الإرجاع<Input name="reason" minLength={3} maxLength={500} required disabled={!enabled}/></label><label className="operation-check"><Checkbox name="confirmed" value="yes" required disabled={!enabled}/> استلمت وفحصت كامل البضاعة وهي قابلة للعودة للمخزون.</label><SubmitButton disabled={!enabled} variant="outline">تسجيل الإرجاع الكامل</SubmitButton><Notice>إرجاع المخزون لا يعني استرداد المبلغ. المرتجعات الجزئية أو التالفة تحتاج مساراً منفصلاً.</Notice></form>}
 </Card>)}
 <div className="operation-pagination">{page>0&&<Button asChild variant="outline"><Link href={href(page-1)}>السابق</Link></Button>}{data?.more&&<Button asChild variant="outline"><Link href={href(page+1)}>التالي</Link></Button>}</div>
 </AdminShell>
}
