import {Suspense} from 'react';
import {redirect} from 'next/navigation';
import Link from '../../../../components/ui/pending-link';
import {AdminShell} from '../../../../components/admin-shell';
import {ModuleLoading} from '../../../../components/module-loading';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from '../../../../components/ui/card';
import {PageToolbar} from '../../../../components/page-toolbar';
import {PagePagination} from '../../../../components/page-pagination';
import {ResponsiveRecords} from '../../../../components/responsive-records';
import {ArrowRight,ReceiptText,Pencil} from 'lucide-react';
import {Button} from '../../../../components/ui/button';
import {Notice} from '../../../../components/ui/notice';
import {Badge} from '../../../../components/ui/badge';
import {EmptyState} from '../../../../components/ui/empty-state';
import {displayDecimal} from '../../../../lib/display-decimal';
import {serverAuth,hasAuthConfig} from '../../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../../lib/staff-access';
import {canManageInventory} from '../../../../lib/inventory-admin';
import {idSchema} from '@overback/validation';
export const dynamic='force-dynamic';
export default async function SupplierPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{page?:string}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageInventory(access.role))redirect('/');
 const id=idSchema.safeParse((await params).id);if(!id.success)redirect('/inventory?tab=suppliers');
 const p=await searchParams,page=/^\d{1,5}$/.test(p.page??'')?Math.min(10000,Number(p.page)):0;
 return <AdminShell title="تفاصيل المورد" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} inventory active="inventory" activeSection="suppliers"><PageToolbar title="تفاصيل المورد" description="بيانات المورد وسجل الاستلامات المرتبطة به."><Button asChild size="sm" variant="outline"><Link href="/inventory?tab=suppliers"><ArrowRight aria-hidden="true"/>العودة إلى الموردين</Link></Button></PageToolbar><Suspense key={id.data+':'+page} fallback={<ModuleLoading/>}><Details client={client} id={id.data} page={page} finance={['owner','admin'].includes(access.role)&&process.env.OVERBACK_SUPPLIER_SETTLEMENTS_ENABLED==='true'}/></Suspense></AdminShell>
}
async function Details({client,id,page,finance}:{client:Awaited<ReturnType<typeof serverAuth>>;id:string;page:number;finance:boolean}){
 const [supplier,receipts]=await Promise.all([client.from('inventory_suppliers').select('id,name_ar,phone,notes,active,created_at').eq('id',id).maybeSingle(),client.from('purchase_receipts').select('id,supplier_reference,total_yer::text,received_at').eq('supplier_id',id).order('received_at',{ascending:false}).order('id').range(page*30,page*30+30)]);
 if(supplier.error||receipts.error)return <Notice error>تعذر تحميل المورد أو سجل مشترياته.</Notice>;
 if(!supplier.data)return <EmptyState title="المورد غير موجود" description="قد يكون السجل حُذف أو أصبح غير متاح." action={<Button asChild><Link href="/inventory?tab=suppliers">الموردون</Link></Button>}/>;
 const r=supplier.data,rows=(receipts.data??[]).slice(0,30),href=(p:number)=>'/inventory/suppliers/'+id+'?page='+p;
 const receiptList='/inventory?tab=receipts&supplier='+id;
 return <><Card className="grid gap-3"><CardHeader><CardTitle>{r.name_ar}</CardTitle><CardDescription>بيانات المورد</CardDescription></CardHeader><CardContent className="grid gap-3"><dl className="grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-muted-foreground">الهاتف</dt><dd><bdi>{r.phone||'غير محدد'}</bdi></dd></div><div><dt className="text-muted-foreground">الحالة</dt><dd><Badge tone={r.active?'success':'neutral'}>{r.active?'نشط':'غير نشط'}</Badge></dd></div>{r.notes&&<div className="sm:col-span-2"><dt className="text-muted-foreground">الملاحظات</dt><dd className="whitespace-pre-wrap break-words">{r.notes}</dd></div>}</dl></CardContent><div className="flex flex-wrap gap-2"><Button asChild><Link href={'/inventory?tab=suppliers&edit='+encodeURIComponent(id)}><Pencil aria-hidden="true"/>تعديل المورد</Link></Button><Button asChild variant="outline"><Link href={receiptList}>تصفية الاستلامات</Link></Button>{finance&&<Button asChild variant="outline"><Link href={'/payments/suppliers?search='+encodeURIComponent(r.name_ar)}>البحث عن حساب المورد المالي</Link></Button>}</div></Card><PageToolbar title="استلامات المورد" description={rows.length+' سجل في الصفحة'}><Button asChild size="sm" variant="outline"><Link href={receiptList}><ReceiptText aria-hidden="true"/>عرض سجل الاستلامات</Link></Button></PageToolbar>{!rows.length?<EmptyState title="لا توجد استلامات في هذه الصفحة" description="ستظهر هنا فواتير الاستلام المرتبطة بهذا المورد."/>:<ResponsiveRecords label="استلامات المورد" titleLabel="مرجع الفاتورة" columns={['تاريخ الاستلام','التكلفة (ر.ي)']} rows={rows.map(x=>({id:String(x.id),title:String(x.supplier_reference),fields:[{label:'تاريخ الاستلام',value:new Intl.DateTimeFormat('ar-YE',{dateStyle:'medium',timeZone:'Asia/Aden'}).format(new Date(x.received_at))},{label:'التكلفة (ر.ي)',value:<bdi>{displayDecimal(x.total_yer)}</bdi>}],detailHref:process.env.OVERBACK_INVENTORY_ALERTS_ENABLED==='true'?'/inventory/receipts/'+x.id:undefined,detailLabel:'عرض التفاصيل'}))}/>}<PagePagination page={page} label="صفحات استلامات المورد" previousHref={page>0?href(page-1):undefined} nextHref={(receipts.data?.length??0)>30&&page<10000?href(page+1):undefined}/></>
}
