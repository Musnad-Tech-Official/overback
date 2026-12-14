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
import {Card} from '../../../components/ui/card';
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
 return <><PageExport page={page} href={'/inventory/export?kind=reconciliation&mode='+(onlyDifferences?'differences':'all')+'&page='+page}/><div className="ob-compact-records">{data.rows.map(r=><Card key={r.variant_id} className="ob-compact-record"><h2 className="font-bold">{r.product_name} · {r.name_ar}</h2><bdi>{r.sku}</bdi><p>الرصيد المسجل: <bdi>{r.balance_quantity}</bdi></p><p>مجموع الدفعات: <bdi>{r.lot_quantity}</bdi> · الفرق: <bdi>{r.lot_difference}</bdi></p><p>صافي الحركات: <bdi>{r.movement_quantity}</bdi> · الفرق: <bdi>{r.movement_difference}</bdi></p><div className="flex flex-wrap items-center justify-between gap-2"><Badge tone={r.lot_difference==='0'&&r.movement_difference==='0'?'success':'warning'}>{r.lot_difference==='0'&&r.movement_difference==='0'?'متطابق':'يتطلب مراجعة'}</Badge><Button asChild variant="ghost" size="sm"><Link href={'/inventory?tab=movements&variant='+r.variant_id}>مراجعة الحركات</Link></Button></div></Card>)}</div>{!data.rows.length&&(page===0&&onlyDifferences?<ReconciliationEmpty/>:<EmptyState title={page>0?'لا توجد سجلات في هذه الصفحة.':'لا توجد أرصدة أو حركات مسجلة.'} description="غيّر نوع التقرير أو الصفحة لعرض السجلات."/>)}<div className="flex gap-2">{page>0&&<Button asChild variant="outline"><Link href={href(page-1)}>السابق</Link></Button>}{data.more&&<Button asChild variant="outline"><Link href={href(page+1)}>التالي</Link></Button>}</div></>;
}
