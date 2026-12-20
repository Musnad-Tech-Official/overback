import {Checkbox} from '../../../components/ui/checkbox';
import {InventoryNavigation} from '../../../components/workspace-navigation';
import {EmptyState} from '../../../components/ui/empty-state';
import Link from '../../../components/ui/pending-link';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../../components/admin-shell';
import {Button} from '../../../components/ui/button';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from '../../../components/ui/card';
import {Badge} from '../../../components/ui/badge';
import {PageToolbar} from '../../../components/page-toolbar';
import {PagePagination} from '../../../components/page-pagination';
import {ResponsiveRecords} from '../../../components/responsive-records';
import {Suspense} from 'react';
import {ModuleLoading} from '../../../components/module-loading';
import {Input} from '../../../components/ui/input';
import {Notice} from '../../../components/ui/notice';
import {SubmitButton} from '../../../components/ui/submit-button';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {canManageInventory} from '../../../lib/inventory-admin';
import {dispatchStatusSchema} from '@overback/validation';
import {loadDispatchQueue,orderStatusLabels} from '@overback/api';
import {updateDispatch} from './actions';
export const dynamic='force-dynamic';
export default async function DispatchPage({searchParams}:{searchParams:Promise<{status?:string;page?:string;result?:string}>}){
 if(!hasAuthConfig())redirect('/');const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!canManageInventory(access.role))redirect('/');
 const p=await searchParams,s=dispatchStatusSchema.safeParse(p.status),status=s.success?s.data:'ready_for_dispatch',page=/^\d{1,5}$/.test(p.page??'')?Math.min(Number(p.page),10000):0,enabled=process.env.OVERBACK_DISPATCH_TEST_ENABLED==='true';
 return <AdminShell title="تسليم واستلام الطلبات" role={access.role} active="inventory" activeSection="dispatch">
 <InventoryNavigation active="dispatch"/><PageToolbar title="تسليم واستلام الطلبات" pageHeading description="تحقق من البضاعة والمندوب قبل تسجيل حركة المخزون."/>
 <nav className="ob-workspace-modes" aria-label="حالة الشحن">{dispatchStatusSchema.options.map(v=><Button key={v} asChild variant={v===status?'default':'outline'}><Link href={'/inventory/dispatch?status='+v} aria-current={v===status?'page':undefined}>{orderStatusLabels[v]}</Link></Button>)}</nav>
 {!enabled&&<Notice>الشحن والإرجاع إلى المخزن متوقفان في إعدادات المتجر. يمكنك مراجعة الطلبات دون تسجيل أي حركة.</Notice>}
 {p.result==='saved'?<Notice>تم تسجيل حركة المخزون.</Notice>:p.result==='courier-unavailable'?<Notice error>لم يُعيّن مندوب نشط لهذا الطلب. راجع إسناد الطلب قبل الشحن.</Notice>:p.result==='state-changed'?<Notice error>تغيرت حالة الطلب أو سبق تسجيل الحركة. راجع قائمة الحالات قبل المحاولة.</Notice>:p.result==='payment-pending'?<Notice error>لم يُعتمد التحويل بعد. راجع قسم المدفوعات.</Notice>:p.result==='stock-conflict'?<Notice error>تعارضت الكمية أو الدفعة أو تخصيص المخزون. راجع حركة المخزون قبل إعادة المحاولة.</Notice>:p.result==='disabled'?<Notice error>الشحن الفعلي غير مفعّل.</Notice>:p.result?<Notice error>تعذر تأكيد حركة المخزون. راجع الحالة الحالية قبل المحاولة.</Notice>:null}
 <Suspense key={status+':'+page+':'+(p.result??'')} fallback={<ModuleLoading/>}><Queue client={client} status={status} page={page} enabled={enabled} canAssign={access.role==='owner'||access.role==='admin'}/></Suspense>
 </AdminShell>;
}
async function Queue({client,status,page,enabled,canAssign}:{canAssign:boolean;client:Awaited<ReturnType<typeof serverAuth>>;status:typeof dispatchStatusSchema.options[number];page:number;enabled:boolean}){
 const data=await loadDispatchQueue(client,status,page).catch(()=>null);
 const href=(n:number)=>'/inventory/dispatch?status='+status+'&page='+n;
 return <>{!data?<Notice error>تعذر تحميل قائمة الشحن. <a className="underline" href={href(page)}>إعادة المحاولة</a></Notice>:!data.rows.length&&page>0?<EmptyState title="لا توجد طلبات في هذه الصفحة." description="قد تكون حالة بعض الطلبات قد تغيّرت." action={<Button asChild variant="outline"><Link href={href(0)}>العودة لأول صفحة</Link></Button>}/>:!data.rows.length?<EmptyState title="لا توجد طلبات في هذه الحالة." description="ستظهر الطلبات التي تصل إلى الحالة المحددة هنا."/>:data.rows.map(o=><Card key={o.order_id} className="operation-card grid gap-3"><CardHeader><div className="flex flex-wrap items-center justify-between gap-2"><CardTitle>طلب {o.order_id.slice(0,8)}</CardTitle><Badge tone={o.status==='delivery_failed'?'warning':'neutral'}>{orderStatusLabels[o.status]}</Badge></div><CardDescription>{o.area_name} · {o.courier_label??'لم يعين مندوب'}</CardDescription></CardHeader><CardContent className="grid gap-3 px-0"><ResponsiveRecords label="بنود الطلب" titleLabel="المنتج والخيار" columns={['الكمية']} rows={o.lines.map(l=>({id:l.variant_id,title:l.product_name+' · '+l.variant_name,subtitle:<bdi>{l.sku}</bdi>,fields:[{label:'الكمية',value:<bdi>{l.quantity}</bdi>}]}))}/></CardContent>
 {o.status==='ready_for_dispatch'&&(!o.courier_id||!o.courier_available)&&<>
  {o.courier_id&&<Notice error>المندوب المعيّن غير متاح.</Notice>}
  {canAssign?<Button asChild variant="outline"><Link href={'/orders?order='+o.order_id+'#order-actions'}>{o.courier_id?'تغيير المندوب':'تعيين مندوب'}</Link></Button>:<Notice>اطلب من مسؤول الطلبات تعيين مندوب نشط قبل تسليم البضاعة.</Notice>}
 </>}
 {enabled&&o.status==='ready_for_dispatch'&&o.courier_id&&o.courier_available&&<form action={updateDispatch} className="grid gap-2"><input type="hidden" name="page" value={page}/><input type="hidden" name="order_id" value={o.order_id}/><input type="hidden" name="action" value="dispatch"/><label className="operation-check"><Checkbox name="confirmed" value="yes" required/> سلمت كامل البضاعة للمندوب المعين.</label><SubmitButton>تسجيل خروج المخزون</SubmitButton></form>}
 {enabled&&o.status==='delivery_failed'&&<form action={updateDispatch} className="grid gap-2"><input type="hidden" name="page" value={page}/><input type="hidden" name="order_id" value={o.order_id}/><input type="hidden" name="action" value="return"/><label>سبب الإرجاع<Input name="reason" minLength={3} maxLength={500} required/></label><label className="operation-check"><Checkbox name="confirmed" value="yes" required/> استلمت وفحصت كامل البضاعة وهي قابلة للعودة للمخزون.</label><SubmitButton variant="outline">تسجيل الإرجاع الكامل</SubmitButton><Notice>إرجاع المخزون لا يعني استرداد المبلغ. المرتجعات الجزئية أو التالفة تحتاج مساراً منفصلاً.</Notice></form>}
 </Card>)}
 {data&&<PagePagination page={page} previousHref={page>0?href(page-1):undefined} nextHref={data.more&&page<10000?href(page+1):undefined}/>}
 </>;
}
