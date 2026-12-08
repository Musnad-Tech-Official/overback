import {Suspense} from 'react';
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
 return <AdminShell title="مطابقة أرصدة المخزون" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} inventory active="inventory">
 <nav className="module-tabs" aria-label="مطابقة الأرصدة"><Button asChild variant="ghost"><Link href="/inventory">المخزون</Link></Button><Button asChild variant={onlyDifferences?'default':'outline'}><Link href="/inventory/reconciliation">الاختلافات فقط</Link></Button><Button asChild variant={!onlyDifferences?'default':'outline'}><Link href="/inventory/reconciliation?mode=all">كل الأرصدة المسجلة</Link></Button></nav>
 <Notice>يقارن التقرير الكمية الفعلية المسجلة بمجموع الدفعات والحركات، ولا يجري أي تعديل تلقائي. لا يحسب الحجوزات أو القيمة المالية ولا يثبت سلامة الجرد الفعلي.</Notice>
 <Suspense key={String(onlyDifferences)+':'+page} fallback={<ModuleLoading/>}><Report client={client} page={page} onlyDifferences={onlyDifferences}/></Suspense></AdminShell>;
}
async function Report({client,page,onlyDifferences}:{client:Awaited<ReturnType<typeof serverAuth>>;page:number;onlyDifferences:boolean}){
 const data=await loadInventoryReconciliation(client,page,onlyDifferences).catch(()=>null);
 const href=(p:number)=>'/inventory/reconciliation?mode='+(onlyDifferences?'differences':'all')+'&page='+p;
 if(!data)return <Notice error>تعذر تحميل تقرير المطابقة. تحقق من الاتصال والترحيل.</Notice>;
 return <><Card className="flex flex-wrap items-center justify-between gap-2"><p>تصدير أحدث بيانات الصفحة {page+1} فقط (حتى 30 سجلًا).</p><Button asChild variant="outline"><a download href={'/inventory/export?kind=reconciliation&mode='+(onlyDifferences?'differences':'all')+'&page='+page}>تصدير الصفحة الحالية CSV</a></Button></Card><div className="grid gap-3 sm:grid-cols-2">{data.rows.map(r=><Card key={r.variant_id} className="grid gap-2"><h2 className="font-bold">{r.product_name} · {r.name_ar}</h2><bdi>{r.sku}</bdi><p>الرصيد المسجل: <bdi>{r.balance_quantity}</bdi></p><p>مجموع الدفعات: <bdi>{r.lot_quantity}</bdi> · الفرق: <bdi>{r.lot_difference}</bdi></p><p>صافي الحركات: <bdi>{r.movement_quantity}</bdi> · الفرق: <bdi>{r.movement_difference}</bdi></p><p>{r.lot_difference==='0'&&r.movement_difference==='0'?'متطابق':'يتطلب مراجعة'}</p></Card>)}</div>{!data.rows.length&&<Card>{page>0?'لا توجد سجلات في هذه الصفحة.':onlyDifferences?'لا توجد اختلافات كمية مسجلة.':'لا توجد أرصدة أو حركات مسجلة.'}</Card>}<div className="flex gap-2">{page>0&&<Button asChild variant="outline"><Link href={href(page-1)}>السابق</Link></Button>}{data.more&&<Button asChild variant="outline"><Link href={href(page+1)}>التالي</Link></Button>}</div></>;
}
