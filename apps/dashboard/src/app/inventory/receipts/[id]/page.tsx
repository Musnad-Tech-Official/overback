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
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from '../../../../components/ui/card';
import {PageToolbar} from '../../../../components/page-toolbar';
import {PagePagination} from '../../../../components/page-pagination';
import {ResponsiveRecords} from '../../../../components/responsive-records';
import {ArrowRight} from 'lucide-react';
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
 return <AdminShell title="تفاصيل الاستلام" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} inventory active="inventory"><PageToolbar title="تفاصيل الاستلام" description="الفاتورة الأصلية والدفعات والمرتجعات المرتبطة بها."><Button asChild size="sm" variant="outline"><Link href="/inventory?tab=receipts"><ArrowRight aria-hidden="true"/>العودة للاستلامات</Link></Button></PageToolbar><Suspense key={id.data+':'+page+':'+(p.returnResult??'')} fallback={<ModuleLoading/>}><ReceiptBody client={client} id={id.data} page={page} returnsPage={/^\d{1,5}$/.test(p.returnsPage??'')?Math.min(Number(p.returnsPage),10000):0} result={p.returnResult} canReturn={['owner','admin'].includes(access.role)}/></Suspense></AdminShell>;
}
async function ReceiptBody({client,id,page,returnsPage,result,canReturn}:{client:Awaited<ReturnType<typeof serverAuth>>;id:string;page:number;returnsPage:number;result?:string;canReturn:boolean}){
 const [data,returns]=await Promise.all([loadInventoryReceiptDetail(client,id,page).catch(()=>undefined),process.env.OVERBACK_SUPPLIER_RETURNS_ENABLED==='true'?loadSupplierReturns(client,id,returnsPage).catch(()=>null):Promise.resolve(undefined)]);
 if(data===undefined)return <Notice error>تعذر تحميل الاستلام. تحقق من الاتصال والترحيل.</Notice>;
 if(data===null)return <Notice>لم يتم العثور على الاستلام.</Notice>;
 const href=(p:number,r=returnsPage)=>'/inventory/receipts/'+id+'?page='+p+'&returnsPage='+r;
 return <><Card className="grid gap-3"><CardHeader><CardTitle>فاتورة المورد: <bdi>{data.supplier_reference}</bdi></CardTitle><CardDescription>{data.supplier_name}</CardDescription></CardHeader><CardContent><dl className="grid gap-3 text-sm sm:grid-cols-3"><div><dt className="text-muted-foreground">تاريخ الاستلام</dt><dd>{new Intl.DateTimeFormat('ar-YE',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Aden'}).format(new Date(data.received_at))}</dd></div><div><dt className="text-muted-foreground">إجمالي تكلفة الاستلام الأصلية</dt><dd className="font-bold"><bdi>{displayDecimal(data.total_yer)}</bdi> ر.ي</dd></div><div><dt className="text-muted-foreground">عدد الدفعات</dt><dd><bdi>{data.lot_count}</bdi></dd></div></dl></CardContent></Card><CompactInfo>الاستلام ليس سدادًا للمورد. الرصيد الحالي للدفعة ليس بالضرورة المتاح للبيع.</CompactInfo>{result&&<Notice error={result!=='posted'}>{result==='posted'?'تم ترحيل المرتجع وخصم ذمة المورد.':result==='stale'?'تغير رصيد الدفعة، أعد المحاولة.':result==='stock-conflict'?'الكمية غير متاحة أو محجوزة أو تتجاوز المستلم. راجع الدفعة.':result==='credit-conflict'?'قيمة الخصم تتجاوز مستحقات المورد. راجع كشف الحساب.':result==='accounting-required'?'يجب استكمال القيد المحاسبي وحساب المورد أولاً.':result==='request-conflict'?'سبق تسجيل هذه العملية ببيانات مختلفة. راجع سجل المرتجعات.':'تعذر تأكيد ترحيل المرتجع. راجع سجل المرتجعات قبل المحاولة.'}</Notice>}{returns===null&&<Notice error>تعذر تحميل مرتجعات المورد.</Notice>}{returns&&!returns.enabled&&<Notice>المرتجعات المالية غير متاحة قبل تفعيل المحاسبة.</Notice>}<PageToolbar title="دفعات الاستلام" description="الكميات الحالية والتكلفة الأصلية."/>
 {data.lots.length>0&&<ResponsiveRecords label="دفعات الاستلام" titleLabel="المنتج والخيار" columns={['رقم الدفعة','المستلم','الحالي','تكلفة الوحدة (ر.ي)','تكلفة البند (ر.ي)','انتهاء الصلاحية']} rows={data.lots.map(l=>({id:l.id,title:l.product_name+' · '+l.name_ar,subtitle:<bdi>{l.sku}</bdi>,fields:[{label:'رقم الدفعة',value:<bdi>{l.lot_code}</bdi>},{label:'المستلم',value:<bdi>{l.received_quantity}</bdi>},{label:'الحالي',value:<bdi>{l.current_quantity}</bdi>},{label:'تكلفة الوحدة (ر.ي)',value:<bdi>{displayDecimal(l.unit_cost_yer)}</bdi>},{label:'تكلفة البند (ر.ي)',value:<bdi>{displayDecimal(l.received_cost_yer)}</bdi>},{label:'انتهاء الصلاحية',value:<bdi>{l.expires_on??'غير محدد'}</bdi>}],footerActions:returns?.enabled&&canReturn&&Number(l.current_quantity)>0?<OperationDialog label="تسجيل مرتجع مؤكد للمورد"><form action={returnLot} className="grid gap-2 pt-3"><input type="hidden" name="id" value={randomUUID()}/><input type="hidden" name="receipt" value={id}/><input type="hidden" name="lot" value={l.id}/><input type="hidden" name="expected" value={l.current_quantity}/><Notice>أكد تسليم البضاعة وموافقة المورد على خصم تكلفتها الأصلية من المستحقات. لا يتم تحويل أموال.</Notice><label>الكمية<Input name="quantity" type="number" min={1} max={Math.min(Number(l.current_quantity),Number(l.received_quantity))} required/></label><label>مرجع إشعار الخصم من المورد<Input name="reference" required maxLength={120}/></label><label>سبب المرتجع<Input name="reason" required minLength={3} maxLength={500}/></label><label className="operation-check"><Checkbox name="confirmed" value="yes" required/> أؤكد تسليم الكمية للمورد وموافقته على الخصم.</label><Button type="submit" variant="danger" pendingLabel="جارٍ الترحيل…">تأكيد المرتجع</Button></form></OperationDialog>:undefined}))}/>} {!data.lots.length&&<EmptyState title="لا توجد دفعات في هذه الصفحة." description="انتقل إلى صفحة أخرى إن وجدت."/>}{returns&&<Card className="grid gap-2"><h2 className="font-bold">مرتجعات المورد المؤكدة</h2>{returns.rows.map(r=><div key={r.id}><p>دفعة <bdi>{r.lot_code}</bdi> · كمية <bdi>{r.quantity}</bdi> · خصم من الذمة <bdi>{displayDecimal(r.credit_yer)}</bdi> ر.ي</p><p>مرجع <bdi>{r.credit_reference}</bdi> · {r.reason}</p></div>)}{!returns.rows.length&&<p>لا توجد مرتجعات.</p>}<PagePagination page={returnsPage} label="صفحات مرتجعات المورد" previousHref={returnsPage>0?href(page,returnsPage-1):undefined} nextHref={returns.more&&returnsPage<10000?href(page,returnsPage+1):undefined}/></Card>}<PagePagination page={page} label="صفحات دفعات الاستلام" previousHref={page>0?href(page-1):undefined} nextHref={data.more&&page<10000?href(page+1):undefined}/></>;
}
