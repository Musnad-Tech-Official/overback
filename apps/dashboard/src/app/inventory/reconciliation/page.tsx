import {PagePagination} from '../../../components/page-pagination';
import {Suspense} from 'react';
import {InventoryNavigation} from '../../../components/workspace-navigation';
import {CompactInfo,PageExport,ReconciliationEmpty} from '../../../components/inventory-workspace';
import {EmptyState} from '../../../components/ui/empty-state';
import {Badge} from '../../../components/ui/badge';
import {redirect} from 'next/navigation';
import Link from '../../../components/ui/pending-link';
import {AdminShell} from '../../../components/admin-shell';
import {ModuleLoading} from '../../../components/module-loading';
import {Button} from '../../../components/ui/button';
import {ResponsiveRecords} from '../../../components/responsive-records';
import {Notice} from '../../../components/ui/notice';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../lib/staff-access';
import {canManageInventory} from '../../../lib/inventory-admin';
import {loadInventoryReconciliation} from '@overback/api';
export const dynamic='force-dynamic';
export default async function Reconciliation({searchParams}:{searchParams:Promise<{mode?:string;page?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_INVENTORY_RECONCILIATION_ENABLED!=='true')redirect('/inventory');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageInventory(access.role))redirect('/');
 const p=await searchParams,onlyDifferences=p.mode!=='all',page=/^\d{1,5}$/.test(p.page??'')?Math.min(Number(p.page),10000):0;
 return <AdminShell title="مطابقة المخزون" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} inventory active="inventory">
 <InventoryNavigation active="reconciliation"/><nav className="ob-workspace-modes" aria-label="مطابقة الأرصدة"><Button asChild variant={onlyDifferences?'default':'outline'}><Link href="/inventory/reconciliation">الاختلافات فقط</Link></Button><Button asChild variant={!onlyDifferences?'default':'outline'}><Link href="/inventory/reconciliation?mode=all">كل الأرصدة المسجلة</Link></Button></nav>
 <CompactInfo>يقارن الرصيد بمجموع الدفعات والحركات دون تعديل تلقائي. لا يحسب الحجوزات أو القيمة المالية ولا يغني عن الجرد الفعلي.</CompactInfo>
 <Suspense key={String(onlyDifferences)+':'+page} fallback={<ModuleLoading/>}><Report client={client} page={page} onlyDifferences={onlyDifferences}/></Suspense></AdminShell>;
}
async function Report({client,page,onlyDifferences}:{client:Awaited<ReturnType<typeof serverAuth>>;page:number;onlyDifferences:boolean}){
 const data=await loadInventoryReconciliation(client,page,onlyDifferences).catch(()=>null);
 const href=(p:number)=>'/inventory/reconciliation?mode='+(onlyDifferences?'differences':'all')+'&page='+p;
 if(!data)return <Notice error>تعذر تحميل تقرير المطابقة. تحقق من الاتصال والترحيل.</Notice>;
 return <><PageExport page={page} href={'/inventory/export?kind=reconciliation&mode='+(onlyDifferences?'differences':'all')+'&page='+page}/>{data.rows.length>0&&<ResponsiveRecords label="مطابقة المخزون" titleLabel="المنتج والخيار" columns={['الرصيد المسجل','مجموع الدفعات','فرق الدفعات','صافي الحركات','فرق الحركات','الحالة']} rows={data.rows.map(r=>({id:r.variant_id,title:r.product_name+' · '+r.name_ar,subtitle:<bdi>{r.sku}</bdi>,fields:[{label:'الرصيد المسجل',value:<bdi>{r.balance_quantity}</bdi>},{label:'مجموع الدفعات',value:<bdi>{r.lot_quantity}</bdi>},{label:'فرق الدفعات',value:<bdi>{r.lot_difference}</bdi>},{label:'صافي الحركات',value:<bdi>{r.movement_quantity}</bdi>},{label:'فرق الحركات',value:<bdi>{r.movement_difference}</bdi>},{label:'الحالة',value:<Badge tone={r.lot_difference==='0'&&r.movement_difference==='0'?'success':'warning'}>{r.lot_difference==='0'&&r.movement_difference==='0'?'متطابق':'يتطلب مراجعة'}</Badge>}],detailHref:'/inventory?tab=movements&variant='+r.variant_id,detailLabel:'مراجعة الحركات'}))}/>} {!data.rows.length&&(page===0&&onlyDifferences?<ReconciliationEmpty/>:<EmptyState title={page>0?'لا توجد سجلات في هذه الصفحة.':'لا توجد أرصدة أو حركات مسجلة.'} description="غيّر نوع التقرير أو الصفحة لعرض السجلات."/>)}<PagePagination page={page} previousHref={page>0?href(page-1):undefined} nextHref={data.more&&page<10000?href(page+1):undefined}/></>;
}
