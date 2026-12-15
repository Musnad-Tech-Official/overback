import {PagePagination} from '../../../components/page-pagination';
import {Suspense} from 'react';
import {InventoryNavigation} from '../../../components/workspace-navigation';
import {CompactInfo,PageExport,ReconciliationEmpty} from '../../../components/inventory-workspace';
import {EmptyState} from '../../../components/ui/empty-state';
import {Badge} from '../../../components/ui/badge';
import {Card,CardHeader,CardTitle,CardDescription} from '../../../components/ui/card';
import {Boxes,ClipboardCheck} from 'lucide-react';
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
const zeroDifference=(value:string)=>/^[+-]?0+(?:\.0+)?$/.test(value);
export default async function Reconciliation({searchParams}:{searchParams:Promise<{mode?:string;page?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_INVENTORY_RECONCILIATION_ENABLED!=='true')redirect('/inventory');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageInventory(access.role))redirect('/');
 const p=await searchParams,onlyDifferences=p.mode!=='all',page=/^\d{1,5}$/.test(p.page??'')?Math.min(Number(p.page),10000):0;
 return <AdminShell title="مطابقة المخزون" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} inventory active="inventory">
 <InventoryNavigation active="reconciliation"/><nav className="ob-workspace-modes" aria-label="مطابقة الأرصدة"><Button asChild variant={onlyDifferences?'default':'outline'}><Link href="/inventory/reconciliation" aria-current={onlyDifferences?"page":undefined}>الاختلافات فقط</Link></Button><Button asChild variant={!onlyDifferences?'default':'outline'}><Link href="/inventory/reconciliation?mode=all" aria-current={!onlyDifferences?"page":undefined}>كل الأرصدة المسجلة</Link></Button></nav>
 <CompactInfo>يقارن الرصيد بمجموع الدفعات والحركات دون تعديل تلقائي. لا يحسب الحجوزات أو القيمة المالية ولا يغني عن الجرد الفعلي.</CompactInfo>
 <Suspense key={String(onlyDifferences)+':'+page} fallback={<ModuleLoading/>}><Report client={client} page={page} onlyDifferences={onlyDifferences}/></Suspense></AdminShell>;
}
async function Report({client,page,onlyDifferences}:{client:Awaited<ReturnType<typeof serverAuth>>;page:number;onlyDifferences:boolean}){
 const data=await loadInventoryReconciliation(client,page,onlyDifferences).catch(()=>null);
 const href=(p:number)=>'/inventory/reconciliation?mode='+(onlyDifferences?'differences':'all')+'&page='+p;
 if(!data)return <Notice error>تعذر تحميل تقرير المطابقة. تحقق من الاتصال والترحيل.</Notice>;
 const matches=data.rows.filter(r=>zeroDifference(r.lot_difference)&&zeroDifference(r.movement_difference)).length;
 return <><div className="grid grid-cols-2 gap-2 sm:grid-cols-3"><Card><CardHeader><CardDescription>سجلات الصفحة</CardDescription><CardTitle className="text-2xl tabular-nums">{data.rows.length}</CardTitle></CardHeader></Card><Card><CardHeader><CardDescription>متطابقة في الصفحة</CardDescription><CardTitle className="text-2xl tabular-nums">{matches}</CardTitle></CardHeader></Card><Card><CardHeader><CardDescription>تحتاج مراجعة في الصفحة</CardDescription><CardTitle className="text-2xl tabular-nums">{data.rows.length-matches}</CardTitle></CardHeader></Card></div><PageExport page={page} href={'/inventory/export?kind=reconciliation&mode='+(onlyDifferences?'differences':'all')+'&page='+page}/>{data.rows.length>0&&<ResponsiveRecords label="مطابقة المخزون" titleLabel="المنتج والخيار" columns={['الرصيد المسجل','مجموع الدفعات','فرق الدفعات','صافي الحركات','فرق الحركات','الحالة']} rows={data.rows.map(r=>({id:r.variant_id,title:r.product_name+' · '+r.name_ar,subtitle:<bdi>{r.sku}</bdi>,fields:[{label:'الرصيد المسجل',value:<bdi>{r.balance_quantity}</bdi>},{label:'مجموع الدفعات',value:<bdi>{r.lot_quantity}</bdi>},{label:'فرق الدفعات',value:<bdi>{r.lot_difference}</bdi>},{label:'صافي الحركات',value:<bdi>{r.movement_quantity}</bdi>},{label:'فرق الحركات',value:<bdi>{r.movement_difference}</bdi>},{label:'الحالة',value:<Badge tone={zeroDifference(r.lot_difference)&&zeroDifference(r.movement_difference)?'success':'warning'}>{zeroDifference(r.lot_difference)&&zeroDifference(r.movement_difference)?'متطابق':'يتطلب مراجعة'}</Badge>}],detailHref:'/inventory?tab=movements&variant='+r.variant_id,detailLabel:'مراجعة الحركات',footerActions:<><Button asChild size="sm" variant="outline"><Link href={'/inventory?tab=lots&variant='+encodeURIComponent(r.variant_id)}><ClipboardCheck aria-hidden="true"/>الدفعات والجرد</Link></Button><Button asChild size="sm" variant="ghost"><Link href={'/inventory?tab=balances&variant='+encodeURIComponent(r.variant_id)}><Boxes aria-hidden="true"/>الرصيد</Link></Button></>}))}/>} {!data.rows.length&&(page===0&&onlyDifferences?<ReconciliationEmpty/>:<EmptyState title={page>0?'لا توجد سجلات في هذه الصفحة.':'لا توجد أرصدة أو حركات مسجلة.'} description="غيّر نوع التقرير أو الصفحة لعرض السجلات."/>)}<PagePagination page={page} previousHref={page>0?href(page-1):undefined} nextHref={data.more&&page<10000?href(page+1):undefined}/></>;
}
