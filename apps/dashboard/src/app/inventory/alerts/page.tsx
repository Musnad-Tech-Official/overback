import {PagePagination} from '../../../components/page-pagination';
import {Suspense} from 'react';
import {InventoryNavigation} from '../../../components/workspace-navigation';
import {OperationDialog} from '../../../components/operation-dialog';
import {CompactInfo,PageExport} from '../../../components/inventory-workspace';
import {EmptyState} from '../../../components/ui/empty-state';
import {Badge} from '../../../components/ui/badge';
import {redirect} from 'next/navigation';
import Link from '../../../components/ui/pending-link';
import {AdminShell} from '../../../components/admin-shell';
import {ModuleLoading} from '../../../components/module-loading';
import {ResponsiveRecords} from '../../../components/responsive-records';
import {Notice} from '../../../components/ui/notice';
import {Button} from '../../../components/ui/button';
import {Input} from '../../../components/ui/input';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../lib/staff-access';
import {canManageInventory} from '../../../lib/inventory-admin';
import {inventoryMonitorModeSchema} from '@overback/validation';
import {loadInventoryMonitor} from '@overback/api';
import {saveThreshold} from './actions';
export const dynamic='force-dynamic';
const labels={low:'النقص والنفاد',expiry:'قرب انتهاء الصلاحية',expired:'منتهي الصلاحية',settings:'حدود إعادة الطلب'} as const;
export default async function InventoryAlerts({searchParams}:{searchParams:Promise<{mode?:string;page?:string;days?:string;result?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_INVENTORY_ALERTS_ENABLED!=='true')redirect('/inventory');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageInventory(access.role))redirect('/');
 const p=await searchParams,parsed=inventoryMonitorModeSchema.safeParse(p.mode),mode=parsed.success?parsed.data:'low',page=/^\d{1,5}$/.test(p.page??'')?Math.min(Number(p.page),10000):0,days=[7,30,60,90].includes(Number(p.days))?Number(p.days):30;
 return <AdminShell title="تنبيهات المخزون" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} inventory active="inventory">
 <InventoryNavigation active="alerts"/><nav className="ob-workspace-modes" aria-label="تنبيهات المخزون">{Object.entries(labels).map(([key,label])=><Button key={key} asChild variant={mode===key?'default':'outline'}><Link href={'/inventory/alerts?mode='+key+'&days='+days}>{label}</Link></Button>)}</nav>
 <CompactInfo>التنبيهات حسب الرصيد الفعلي قبل الحجوزات. حد إعادة الطلب اختياري ولا ينشئ شراءً أو حركة مخزون.</CompactInfo>
 {p.result==='saved'?<Notice>تم حفظ حد إعادة الطلب.</Notice>:p.result?<Notice error>{p.result==='stale'?'تغير الحد من جلسة أخرى. راجع القيمة الحالية.':'تعذر حفظ الحد.'}</Notice>:null}
 {mode==='expiry'&&<nav className="ob-workspace-modes" aria-label="فترة التنبيه">{[7,30,60,90].map(d=><Button key={d} asChild variant={d===days?'default':'outline'}><Link href={'/inventory/alerts?mode=expiry&days='+d}>{d} يوم</Link></Button>)}</nav>}
 <Suspense key={mode+':'+page+':'+days+':'+(p.result??'')} fallback={<ModuleLoading/>}><AlertList client={client} mode={mode} page={page} days={days}/></Suspense></AdminShell>;
}
async function AlertList({client,mode,page,days}:{client:Awaited<ReturnType<typeof serverAuth>>;mode:keyof typeof labels;page:number;days:number}){
 const data=await loadInventoryMonitor(client,mode,page,days).catch(()=>null),href=(p:number)=>'/inventory/alerts?mode='+mode+'&days='+days+'&page='+p;
 if(!data)return <Notice error>تعذر تحميل التنبيهات. تحقق من الاتصال والترحيل.</Notice>;
 return <><PageExport page={page} href={'/inventory/export?kind=alerts&mode='+mode+'&days='+days+'&page='+page}/>{data.stock.length>0&&<ResponsiveRecords label="تنبيهات الأرصدة" titleLabel="المنتج والخيار" columns={['الرصيد الفعلي','حد إعادة الطلب','الحالة']} rows={data.stock.map(r=>({id:r.variant_id,title:r.product_name+' · '+r.name_ar,subtitle:<bdi>{r.sku}</bdi>,fields:[{label:'الرصيد الفعلي',value:<bdi>{r.physical_quantity}</bdi>},{label:'حد إعادة الطلب',value:<bdi>{r.reorder_quantity??'غير محدد'}</bdi>},{label:'الحالة',value:Number(r.physical_quantity)===0?<Badge tone="danger">نافد</Badge>:mode==='low'?<Badge tone="warning">منخفض</Badge>:<Badge tone="neutral">مسجل</Badge>}],footerActions:<OperationDialog label="تعديل حد إعادة الطلب"><form action={saveThreshold} className="grid gap-2"><input type="hidden" name="variant" value={r.variant_id}/><input type="hidden" name="expected" value={r.reorder_quantity??''}/><input type="hidden" name="mode" value={mode}/><input type="hidden" name="page" value={page}/><label>حد إعادة الطلب (فارغ لإلغاء الحد)<Input name="threshold" type="number" min={0} max={1000000000} step={1} defaultValue={r.reorder_quantity??''}/></label><Button type="submit" pendingLabel="جارٍ الحفظ…">حفظ الحد</Button></form></OperationDialog>}))}/>}
 {data.lots.length>0&&<ResponsiveRecords label="تنبيهات الدفعات" titleLabel="المنتج والخيار" columns={['الدفعة','الكمية المتبقية','انتهاء الصلاحية']} rows={data.lots.map(r=>({id:r.lot_id,title:r.product_name+' · '+r.name_ar,fields:[{label:'الدفعة',value:<bdi>{r.lot_code}</bdi>},{label:'الكمية المتبقية',value:<bdi>{r.physical_quantity}</bdi>},{label:'انتهاء الصلاحية',value:<Badge tone={mode==='expired'?'danger':'warning'}>{r.expires_on}</Badge>}],detailHref:'/inventory?tab=lots&variant='+r.variant_id,detailLabel:'مراجعة الدفعات والجرد'}))}/>} {!data.stock.length&&!data.lots.length&&<EmptyState title="لا توجد سجلات مطابقة." description="لا توجد نتائج ضمن نوع التنبيه والفترة المحددة."/>}<PagePagination page={page} previousHref={page>0?href(page-1):undefined} nextHref={data.more&&page<10000?href(page+1):undefined}/></>;
}
