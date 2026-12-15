
import {Suspense} from 'react';
import {CompactInfo} from '../../../../components/inventory-workspace';
import {displayDecimal} from '../../../../lib/display-decimal';
import {redirect} from 'next/navigation';
import Link from '../../../../components/ui/pending-link';
import {AdminShell} from '../../../../components/admin-shell';
import {ModuleLoading} from '../../../../components/module-loading';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from '../../../../components/ui/card';
import {PageToolbar} from '../../../../components/page-toolbar';
import {PagePagination} from '../../../../components/page-pagination';
import {ResponsiveRecords} from '../../../../components/responsive-records';
import {EmptyState} from '../../../../components/ui/empty-state';
import {ArrowRight,ReceiptText,History as HistoryIcon} from 'lucide-react';
import {Badge} from '../../../../components/ui/badge';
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
 return <AdminShell title="تفاصيل أمر الشراء" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} inventory active="inventory"><PageToolbar title="سجل أمر الشراء" description="الفواتير وتغييرات التكلفة والقرارات المرتبطة بالأمر."><Button asChild size="sm" variant="outline"><Link href={root}><ArrowRight aria-hidden="true"/>العودة إلى أوامر الشراء</Link></Button></PageToolbar><Suspense key={id.data+':'+rp+':'+vp} fallback={<ModuleLoading/>}><History client={client} id={id.data} rp={rp} vp={vp}/></Suspense></AdminShell>;
}
async function History({client,id,rp,vp}:{client:Awaited<ReturnType<typeof serverAuth>>;id:string;rp:number;vp:number}){
 const d=await loadPurchasePlanHistory(client,id,rp,vp).catch(()=>undefined);
 if(d===undefined)return <Notice error>تعذر تحميل السجل.</Notice>;
 if(d===null)return <Notice>الأمر غير موجود.</Notice>;
 const href=(r:number,v:number)=>root+'/'+id+'?receipts='+r+'&revisions='+v;
 return <><Card className="grid gap-3"><CardHeader><CardTitle>{d.supplier_name}</CardTitle><CardDescription>حالة أمر الشراء: <Badge tone={d.closed_at||d.status==='cancelled'?'neutral':d.status==='approved'?'success':'warning'}>{d.closed_at?'مغلق':labels[d.status]}</Badge></CardDescription></CardHeader><CardContent className="grid gap-3"><p className="text-sm">{d.note||'لا توجد ملاحظات.'}</p><div className="grid gap-2 sm:grid-cols-2"><Card><CardHeader><CardDescription>التكلفة الأصلية (ر.ي)</CardDescription><CardTitle className="text-xl"><bdi>{displayDecimal(d.original_total_yer)}</bdi></CardTitle></CardHeader></Card><Card><CardHeader><CardDescription>إجمالي فواتير الاستلام الأصلية (ر.ي)</CardDescription><CardTitle className="text-xl"><bdi>{displayDecimal(d.received_total_yer)}</bdi></CardTitle></CardHeader></Card></div><p>إنشاء: {time(d.created_at)} · <bdi>{d.created_by.slice(0,8)}</bdi></p>{d.decided_at&&<p>قرار: {time(d.decided_at)} · <bdi>{d.decided_by?.slice(0,8)}</bdi> · {d.decision_note}</p>}{d.closed_at&&<p>إغلاق: {time(d.closed_at)} · <bdi>{d.closed_by?.slice(0,8)}</bdi> · {d.closure_note}</p>}</CardContent></Card><div className="flex flex-wrap gap-2"><Button asChild variant="outline" size="sm"><a href="#plan-receipts"><ReceiptText aria-hidden="true"/>فواتير الاستلام</a></Button><Button asChild variant="outline" size="sm"><a href="#plan-revisions"><HistoryIcon aria-hidden="true"/>تغييرات التكلفة</a></Button></div><CompactInfo>إجمالي الفواتير لا يخصم المرتجعات أو المدفوعات. كشف المورد المالي يعرض الذمة الفعلية.</CompactInfo><Card id="plan-receipts" className="grid gap-3 scroll-mt-24"><CardHeader><CardTitle>فواتير الاستلام</CardTitle></CardHeader>{d.receipts.length?<ResponsiveRecords label="فواتير الاستلام" titleLabel="مرجع الفاتورة" columns={['تاريخ الاستلام','الكمية','الإجمالي (ر.ي)','مرجع الموظف']} rows={d.receipts.map(r=>({id:r.receipt_id,title:r.supplier_reference,fields:[{label:'تاريخ الاستلام',value:time(r.received_at)},{label:'الكمية',value:<bdi>{r.received_quantity}</bdi>},{label:'الإجمالي (ر.ي)',value:<bdi>{displayDecimal(r.total_yer)}</bdi>},{label:'مرجع الموظف',value:<bdi>{r.actor_id.slice(0,8)}</bdi>}],detailHref:process.env.OVERBACK_INVENTORY_ALERTS_ENABLED==='true'?'/inventory/receipts/'+r.receipt_id:undefined,detailLabel:'عرض الفاتورة'}))}/>:<EmptyState title="لا توجد فواتير استلام في هذه الصفحة." description="تظهر هنا الاستلامات المؤكدة."/>}<PagePagination page={rp} label="صفحات فواتير الاستلام" previousHref={rp>0?href(rp-1,vp):undefined} nextHref={d.moreReceipts&&rp<10000?href(rp+1,vp):undefined}/></Card>
 <Card id="plan-revisions" className="grid gap-3 scroll-mt-24"><CardHeader><CardTitle>سجل تغييرات التكلفة</CardTitle></CardHeader>{d.revisions.length?<ResponsiveRecords label="تغييرات التكلفة" titleLabel="الخيار" columns={['التكلفة السابقة (ر.ي)','التكلفة الجديدة (ر.ي)','السبب','التاريخ','مرجع الموظف']} rows={d.revisions.map(r=>({id:r.id,title:r.name_ar,subtitle:<bdi>{r.sku}</bdi>,fields:[{label:'التكلفة السابقة (ر.ي)',value:<bdi>{displayDecimal(r.old_cost)}</bdi>},{label:'التكلفة الجديدة (ر.ي)',value:<bdi>{displayDecimal(r.new_cost)}</bdi>},{label:'السبب',value:r.note},{label:'التاريخ',value:time(r.created_at)},{label:'مرجع الموظف',value:<bdi>{r.actor_id.slice(0,8)}</bdi>}]}))}/>:<EmptyState title="لا توجد تغييرات تكلفة في هذه الصفحة." description="تظهر هنا تعديلات تكلفة الاستلامات القادمة."/>}<PagePagination page={vp} label="صفحات تغييرات التكلفة" previousHref={vp>0?href(rp,vp-1):undefined} nextHref={d.moreRevisions&&vp<10000?href(rp,vp+1):undefined}/></Card></>;
}
