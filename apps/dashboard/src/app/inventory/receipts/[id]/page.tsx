import {Suspense} from 'react';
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
import {loadInventoryReceiptDetail} from '@overback/api';
export const dynamic='force-dynamic';
export default async function ReceiptDetails({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{page?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_INVENTORY_ALERTS_ENABLED!=='true')redirect('/inventory?tab=receipts');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageInventory(access.role))redirect('/');
 const id=idSchema.safeParse((await params).id),p=await searchParams,page=/^\d{1,5}$/.test(p.page??'')?Math.min(Number(p.page),10000):0;
 if(!id.success)redirect('/inventory?tab=receipts');
 return <AdminShell title="تفاصيل استلام المشتريات" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} inventory active="inventory"><Button asChild variant="outline"><Link href="/inventory?tab=receipts">العودة للاستلامات</Link></Button><Suspense key={id.data+':'+page} fallback={<ModuleLoading/>}><ReceiptBody client={client} id={id.data} page={page}/></Suspense></AdminShell>;
}
async function ReceiptBody({client,id,page}:{client:Awaited<ReturnType<typeof serverAuth>>;id:string;page:number}){
 const data=await loadInventoryReceiptDetail(client,id,page).catch(()=>undefined);
 if(data===undefined)return <Notice error>تعذر تحميل الاستلام. تحقق من الاتصال والترحيل.</Notice>;
 if(data===null)return <Notice>لم يتم العثور على الاستلام.</Notice>;
 const href=(p:number)=>'/inventory/receipts/'+id+'?page='+p;
 return <><Card className="grid gap-2"><h2 className="font-bold">فاتورة المورد: <bdi>{data.supplier_reference}</bdi></h2><p>{data.supplier_name}</p><p>{new Intl.DateTimeFormat('ar-YE',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Aden'}).format(new Date(data.received_at))}</p><p>إجمالي تكلفة الاستلام الأصلية: <strong><bdi>{data.total_yer}</bdi> ر.ي</strong></p><p>عدد الدفعات: <bdi>{data.lot_count}</bdi></p></Card><Notice>تكلفة الاستلام الأصلية لا تعني سداد المورد. الكمية الحالية للدفعة قد تختلف عن المستلمة بسبب الحركات اللاحقة؛ ولا تمثل بالضرورة الكمية المتاحة للبيع.</Notice><div className="grid gap-3 sm:grid-cols-2">{data.lots.map(l=><Card key={l.id}><h2 className="font-bold">{l.product_name} · {l.name_ar}</h2><bdi>{l.sku}</bdi><p>رقم الدفعة: <bdi>{l.lot_code}</bdi></p><p>المستلم: <bdi>{l.received_quantity}</bdi> · الحالي: <bdi>{l.current_quantity}</bdi></p><p>تكلفة الوحدة الأصلية: <bdi>{l.unit_cost_yer}</bdi> ر.ي</p><p>تكلفة البند الأصلية: <bdi>{l.received_cost_yer}</bdi> ر.ي</p><p>انتهاء الصلاحية: <bdi>{l.expires_on??'غير محدد'}</bdi></p></Card>)}</div>{!data.lots.length&&<Card>لا توجد دفعات في هذه الصفحة.</Card>}<div className="flex gap-2">{page>0&&<Button asChild variant="outline"><Link href={href(page-1)}>السابق</Link></Button>}{data.more&&<Button asChild variant="outline"><Link href={href(page+1)}>التالي</Link></Button>}</div></>;
}
