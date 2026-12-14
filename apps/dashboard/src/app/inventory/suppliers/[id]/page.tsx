import {Suspense} from 'react';
import {redirect} from 'next/navigation';
import Link from '../../../../components/ui/pending-link';
import {AdminShell} from '../../../../components/admin-shell';
import {ModuleLoading} from '../../../../components/module-loading';
import {Card} from '../../../../components/ui/card';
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
 return <AdminShell title="تفاصيل المورد" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} inventory active="inventory" activeSection="suppliers"><Button asChild variant="ghost"><Link href="/inventory?tab=suppliers">العودة إلى الموردين</Link></Button><Suspense key={id.data+':'+page} fallback={<ModuleLoading/>}><Details client={client} id={id.data} page={page} finance={['owner','admin'].includes(access.role)&&process.env.OVERBACK_SUPPLIER_SETTLEMENTS_ENABLED==='true'}/></Suspense></AdminShell>
}
async function Details({client,id,page,finance}:{client:Awaited<ReturnType<typeof serverAuth>>;id:string;page:number;finance:boolean}){
 const [supplier,receipts]=await Promise.all([client.from('inventory_suppliers').select('id,name_ar,phone,notes,active,created_at').eq('id',id).maybeSingle(),client.from('purchase_receipts').select('id,supplier_reference,total_yer::text,received_at').eq('supplier_id',id).order('received_at',{ascending:false}).order('id').range(page*30,page*30+30)]);
 if(supplier.error||receipts.error)return <Notice error>تعذر تحميل المورد أو سجل مشترياته.</Notice>;
 if(!supplier.data)return <EmptyState title="المورد غير موجود" description="قد يكون السجل حُذف أو أصبح غير متاح." action={<Button asChild><Link href="/inventory?tab=suppliers">الموردون</Link></Button>}/>;
 const r=supplier.data,rows=(receipts.data??[]).slice(0,30),href=(p:number)=>'/inventory/suppliers/'+id+'?page='+p;
 const receiptList='/inventory?tab=receipts&supplier='+id;
 return <><Card className="grid gap-2"><div className="flex flex-wrap items-start justify-between gap-2"><h2 className="font-bold">{r.name_ar}</h2><Badge tone={r.active?'success':'neutral'}>{r.active?'نشط':'غير نشط'}</Badge></div><p>الهاتف: <bdi>{r.phone??'غير محدد'}</bdi></p>{r.notes&&<p className="whitespace-pre-wrap break-words">{r.notes}</p>}<div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link href={receiptList}>تصفية الاستلامات</Link></Button>{finance&&<Button asChild variant="outline"><Link href={'/payments/suppliers?search='+encodeURIComponent(r.name_ar)}>البحث عن حساب المورد المالي</Link></Button>}</div></Card><div className="ob-inventory-toolbar"><h2 className="font-bold">استلامات المورد</h2><span className="text-xs text-muted-foreground">الصفحة {page+1}</span></div>{!rows.length?<EmptyState title="لا توجد استلامات في هذه الصفحة" description="ستظهر هنا فواتير الاستلام المرتبطة بهذا المورد."/>:<div className="ob-compact-records">{rows.map(x=><Card className="ob-compact-record" key={x.id}><strong><bdi>{x.supplier_reference}</bdi></strong><p>{new Intl.DateTimeFormat('ar-YE',{dateStyle:'medium',timeZone:'Asia/Aden'}).format(new Date(x.received_at))}</p><strong><bdi>{displayDecimal(x.total_yer)}</bdi> ر.ي</strong>{process.env.OVERBACK_INVENTORY_ALERTS_ENABLED==='true'&&<Button asChild variant="outline" size="sm"><Link href={'/inventory/receipts/'+x.id}>عرض التفاصيل</Link></Button>}</Card>)}</div>}<nav className="ob-inventory-toolbar">{page>0&&<Button asChild variant="outline"><Link href={href(page-1)}>السابق</Link></Button>}{(receipts.data?.length??0)>30&&<Button asChild variant="outline"><Link href={href(page+1)}>التالي</Link></Button>}</nav></>
}
