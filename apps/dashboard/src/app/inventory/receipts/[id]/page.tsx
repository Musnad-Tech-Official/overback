import {OperationDialog} from '../../../../components/operation-dialog';
import {CompactInfo} from '../../../../components/inventory-workspace';
import {displayDecimal} from '../../../../lib/display-decimal';
import {EmptyState} from '../../../../components/ui/empty-state';
import {Checkbox} from '../../../../components/ui/checkbox';
import {Suspense} from 'react';
import {randomUUID} from 'node:crypto';
import {Input} from '../../../../components/ui/input';
import {returnLot} from './return-actions';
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
import {loadInventoryReceiptDetail,loadSupplierReturns} from '@overback/api';
export const dynamic='force-dynamic';
export default async function ReceiptDetails({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{page?:string;returnsPage?:string;returnResult?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_INVENTORY_ALERTS_ENABLED!=='true')redirect('/inventory?tab=receipts');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageInventory(access.role))redirect('/');
 const id=idSchema.safeParse((await params).id),p=await searchParams,page=/^\d{1,5}$/.test(p.page??'')?Math.min(Number(p.page),10000):0;
 if(!id.success)redirect('/inventory?tab=receipts');
 return <AdminShell title="تفاصيل الاستلام" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} inventory active="inventory"><Button asChild variant="outline"><Link href="/inventory?tab=receipts">العودة للاستلامات</Link></Button><Suspense key={id.data+':'+page+':'+(p.returnResult??'')} fallback={<ModuleLoading/>}><ReceiptBody client={client} id={id.data} page={page} returnsPage={/^\d{1,5}$/.test(p.returnsPage??'')?Math.min(Number(p.returnsPage),10000):0} result={p.returnResult} canReturn={['owner','admin'].includes(access.role)}/></Suspense></AdminShell>;
}
async function ReceiptBody({client,id,page,returnsPage,result,canReturn}:{client:Awaited<ReturnType<typeof serverAuth>>;id:string;page:number;returnsPage:number;result?:string;canReturn:boolean}){
 const [data,returns]=await Promise.all([loadInventoryReceiptDetail(client,id,page).catch(()=>undefined),process.env.OVERBACK_SUPPLIER_RETURNS_ENABLED==='true'?loadSupplierReturns(client,id,returnsPage).catch(()=>null):Promise.resolve(undefined)]);
 if(data===undefined)return <Notice error>تعذر تحميل الاستلام. تحقق من الاتصال والترحيل.</Notice>;
 if(data===null)return <Notice>لم يتم العثور على الاستلام.</Notice>;
 const href=(p:number)=>'/inventory/receipts/'+id+'?page='+p;
 return <><Card className="grid gap-2"><h2 className="font-bold">فاتورة المورد: <bdi>{data.supplier_reference}</bdi></h2><p>{data.supplier_name}</p><p>{new Intl.DateTimeFormat('ar-YE',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Aden'}).format(new Date(data.received_at))}</p><p>إجمالي تكلفة الاستلام الأصلية: <strong><bdi>{displayDecimal(data.total_yer)}</bdi> ر.ي</strong></p><p>عدد الدفعات: <bdi>{data.lot_count}</bdi></p></Card><CompactInfo>الاستلام ليس سدادًا للمورد. الرصيد الحالي للدفعة ليس بالضرورة المتاح للبيع.</CompactInfo>{result&&<Notice error={result!=='posted'}>{result==='posted'?'تم ترحيل المرتجع وخصم ذمة المورد.':result==='stale'?'تغير رصيد الدفعة، أعد المحاولة.':result==='stock-conflict'?'الكمية غير متاحة أو محجوزة أو تتجاوز المستلم. راجع الدفعة.':result==='credit-conflict'?'قيمة الخصم تتجاوز مستحقات المورد. راجع كشف الحساب.':result==='accounting-required'?'يجب استكمال القيد المحاسبي وحساب المورد أولاً.':result==='request-conflict'?'سبق تسجيل هذه العملية ببيانات مختلفة. راجع سجل المرتجعات.':'تعذر تأكيد ترحيل المرتجع. راجع سجل المرتجعات قبل المحاولة.'}</Notice>}{returns===null&&<Notice error>تعذر تحميل مرتجعات المورد.</Notice>}{returns&&!returns.enabled&&<Notice>المرتجعات المالية غير متاحة قبل تفعيل المحاسبة.</Notice>}<div className="ob-compact-records">{data.lots.map(l=><Card key={l.id} className="ob-compact-record"><h2 className="font-bold">{l.product_name} · {l.name_ar}</h2><bdi>{l.sku}</bdi><p>رقم الدفعة: <bdi>{l.lot_code}</bdi></p><p>المستلم: <bdi>{l.received_quantity}</bdi> · الحالي: <bdi>{l.current_quantity}</bdi></p><p>تكلفة الوحدة الأصلية: <bdi>{displayDecimal(l.unit_cost_yer)}</bdi> ر.ي</p><p>تكلفة البند الأصلية: <bdi>{displayDecimal(l.received_cost_yer)}</bdi> ر.ي</p><p>انتهاء الصلاحية: <bdi>{l.expires_on??'غير محدد'}</bdi></p>{returns?.enabled&&canReturn&&Number(l.current_quantity)>0&&<OperationDialog label="تسجيل مرتجع مؤكد للمورد"><form action={returnLot} className="grid gap-2 pt-3"><input type="hidden" name="id" value={randomUUID()}/><input type="hidden" name="receipt" value={id}/><input type="hidden" name="lot" value={l.id}/><input type="hidden" name="expected" value={l.current_quantity}/><Notice>أكد تسليم البضاعة وموافقة المورد على خصم تكلفتها الأصلية من المستحقات. لا يتم تحويل أموال.</Notice><label>الكمية<Input name="quantity" type="number" min={1} max={Math.min(Number(l.current_quantity),Number(l.received_quantity))} required/></label><label>مرجع إشعار الخصم من المورد<Input name="reference" required maxLength={120}/></label><label>سبب المرتجع<Input name="reason" required minLength={3} maxLength={500}/></label><label className="operation-check"><Checkbox name="confirmed" value="yes" required/> أؤكد تسليم الكمية للمورد وموافقته على الخصم.</label><Button type="submit" variant="danger" pendingLabel="جارٍ الترحيل…">تأكيد المرتجع</Button></form></OperationDialog>}</Card>)}</div>{!data.lots.length&&<EmptyState title="لا توجد دفعات في هذه الصفحة." description="انتقل إلى صفحة أخرى إن وجدت."/>}{returns&&<Card className="grid gap-2"><h2 className="font-bold">مرتجعات المورد المؤكدة</h2>{returns.rows.map(r=><div key={r.id}><p>دفعة <bdi>{r.lot_code}</bdi> · كمية <bdi>{r.quantity}</bdi> · خصم من الذمة <bdi>{displayDecimal(r.credit_yer)}</bdi> ر.ي</p><p>مرجع <bdi>{r.credit_reference}</bdi> · {r.reason}</p></div>)}{!returns.rows.length&&<p>لا توجد مرتجعات.</p>}<div className="flex gap-2">{returnsPage>0&&<Button asChild variant="outline"><Link href={href(page)+'&returnsPage='+(returnsPage-1)}>المرتجعات السابقة</Link></Button>}{returns.more&&<Button asChild variant="outline"><Link href={href(page)+'&returnsPage='+(returnsPage+1)}>المزيد من المرتجعات</Link></Button>}</div></Card>}<div className="flex gap-2">{page>0&&<Button asChild variant="outline"><Link href={href(page-1)}>السابق</Link></Button>}{data.more&&<Button asChild variant="outline"><Link href={href(page+1)}>التالي</Link></Button>}</div></>;
}
