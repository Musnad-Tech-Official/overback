
import {Suspense} from 'react';
import {CompactInfo} from '../../../../components/inventory-workspace';
import {displayDecimal} from '../../../../lib/display-decimal';
import {redirect} from 'next/navigation';
import Link from '../../../../components/ui/pending-link';
import {AdminShell} from '../../../../components/admin-shell';
import {ModuleLoading} from '../../../../components/module-loading';
import {Card} from '../../../../components/ui/card';
import {Button} from '../../../../components/ui/button';
import {Notice} from '../../../../components/ui/notice';
import {serverAuth,hasAuthConfig} from '../../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../../lib/staff-access';
import {canManageInventory} from '../../../../lib/inventory-admin';
import {idSchema} from '@overback/validation';
import {loadPurchasePlanHistory} from '@overback/api';
export const dynamic='force-dynamic';
const root='/inventory/purchase-plans';
const pageNumber=(v?:string)=>/^\d{1,5}$/.test(v??'')?Math.min(Number(v),10000):0;
const time=(v:string)=>new Intl.DateTimeFormat('ar-YE',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Aden'}).format(new Date(v));
const labels={draft:'مسودة',approved:'معتمد',cancelled:'ملغى'} as const;
export default async function PlanHistory({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{receipts?:string;revisions?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_PURCHASE_PLANS_ENABLED!=='true'||process.env.OVERBACK_PURCHASE_PLAN_HISTORY_ENABLED!=='true')redirect(root);
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageInventory(access.role))redirect('/');
 const id=idSchema.safeParse((await params).id),p=await searchParams;if(!id.success)redirect(root);
 const rp=pageNumber(p.receipts),vp=pageNumber(p.revisions);
 return <AdminShell title="تفاصيل أمر الشراء" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} inventory active="inventory"><Button asChild variant="outline"><Link href={root}>العودة إلى أوامر الشراء</Link></Button><Suspense key={id.data+':'+rp+':'+vp} fallback={<ModuleLoading/>}><History client={client} id={id.data} rp={rp} vp={vp}/></Suspense></AdminShell>;
}
async function History({client,id,rp,vp}:{client:Awaited<ReturnType<typeof serverAuth>>;id:string;rp:number;vp:number}){
 const d=await loadPurchasePlanHistory(client,id,rp,vp).catch(()=>undefined);
 if(d===undefined)return <Notice error>تعذر تحميل السجل.</Notice>;
 if(d===null)return <Notice>الأمر غير موجود.</Notice>;
 const href=(r:number,v:number)=>root+'/'+id+'?receipts='+r+'&revisions='+v;
 return <><Card className="grid gap-2"><h2 className="font-bold">{d.supplier_name} · {d.closed_at?'مغلق':labels[d.status]}</h2><p>{d.note}</p><p>التكلفة الأصلية: <bdi>{displayDecimal(d.original_total_yer)}</bdi> ر.ي</p><p>إجمالي فواتير الاستلام الأصلية: <bdi>{displayDecimal(d.received_total_yer)}</bdi> ر.ي</p><p>إنشاء: {time(d.created_at)} · <bdi>{d.created_by.slice(0,8)}</bdi></p>{d.decided_at&&<p>قرار: {time(d.decided_at)} · <bdi>{d.decided_by?.slice(0,8)}</bdi> · {d.decision_note}</p>}{d.closed_at&&<p>إغلاق: {time(d.closed_at)} · <bdi>{d.closed_by?.slice(0,8)}</bdi> · {d.closure_note}</p>}</Card><CompactInfo>إجمالي الفواتير لا يخصم المرتجعات أو المدفوعات. كشف المورد المالي يعرض الذمة الفعلية.</CompactInfo><Card className="grid gap-3"><h2 className="font-bold">فواتير الاستلام</h2>{d.receipts.map(r=><div key={r.receipt_id} className="grid gap-2 border-b pb-2"><strong><bdi>{r.supplier_reference}</bdi></strong><p>{time(r.received_at)} · مستلم <bdi>{r.received_quantity}</bdi></p><p>إجمالي <bdi>{displayDecimal(r.total_yer)}</bdi> ر.ي · الموظف <bdi>{r.actor_id.slice(0,8)}</bdi></p><Button asChild variant="outline"><Link href={'/inventory/receipts/'+r.receipt_id}>عرض الفاتورة</Link></Button></div>)}{!d.receipts.length&&<p>لا توجد فواتير استلام في هذه الصفحة.</p>}<div className="flex gap-2">{rp>0&&<Button asChild variant="outline"><Link href={href(rp-1,vp)}>السابق</Link></Button>}{d.moreReceipts&&<Button asChild variant="outline"><Link href={href(rp+1,vp)}>التالي</Link></Button>}</div></Card><Card className="grid gap-3"><h2 className="font-bold">سجل تغييرات التكلفة</h2>{d.revisions.map(r=><div key={r.id} className="border-b pb-2"><strong>{r.name_ar} · <bdi>{r.sku}</bdi></strong><p>من <bdi>{displayDecimal(r.old_cost)}</bdi> إلى <bdi>{displayDecimal(r.new_cost)}</bdi> ر.ي</p><p>{r.note}</p><p>{time(r.created_at)} · الموظف <bdi>{r.actor_id.slice(0,8)}</bdi></p></div>)}{!d.revisions.length&&<p>لا توجد تغييرات تكلفة في هذه الصفحة.</p>}<div className="flex gap-2">{vp>0&&<Button asChild variant="outline"><Link href={href(rp,vp-1)}>السابق</Link></Button>}{d.moreRevisions&&<Button asChild variant="outline"><Link href={href(rp,vp+1)}>التالي</Link></Button>}</div></Card></>;
}
