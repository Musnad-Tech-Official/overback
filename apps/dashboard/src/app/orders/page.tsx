import Link from 'next/link';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../components/admin-shell';
import {Button} from '../../components/ui/button';
import {Card} from '../../components/ui/card';
import {Notice} from '../../components/ui/notice';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../lib/staff-access';
import {codOrderStatusSchema} from '@overback/validation';
import {loadOrders,orderStatusLabels} from '@overback/api';
import {updateOrder} from './actions';
export const dynamic='force-dynamic';
export default async function OrdersPage({searchParams}:{searchParams:Promise<{status?:string;page?:string;result?:string}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','sales'].includes(access.role))redirect('/');
 const p=await searchParams,s=codOrderStatusSchema.safeParse(p.status),status=s.success?s.data:undefined,page=/^\d{1,5}$/.test(p.page??'')?Math.min(10000,Number(p.page)):0;
 let data:Awaited<ReturnType<typeof loadOrders>>|null=null;
 try{data=await loadOrders(client,{page,status})}catch{}
 const href=(n:number)=>'/orders?page='+n+(status?'&status='+status:'');
 return <AdminShell title="إدارة الطلبات" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='sales'} inventory={access.role!=='sales'} orders active="orders">
 <nav className="flex flex-wrap gap-2" aria-label="حالة الطلب"><Button asChild variant={!status?'default':'outline'}><Link href="/orders">الكل</Link></Button>{Object.entries(orderStatusLabels).map(([value,label])=><Button key={value} asChild variant={status===value?'default':'outline'}><Link href={'/orders?status='+value}>{label}</Link></Button>)}</nav>
 {p.result==='saved'?<Notice>تم تحديث الطلب.</Notice>:p.result==='failed'||p.result==='invalid'?<Notice error>تعذر تحديث الطلب. تحقق من الحالة والصلاحيات.</Notice>:null}
 {!data?<Notice error>تعذر تحميل الطلبات.</Notice>:data.rows.length===0?<Card>لا توجد طلبات في هذه الصفحة.</Card>:data.rows.map(o=><Card key={o.id} className="grid gap-3">
 <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold">طلب {o.id.slice(0,8)} — {orderStatusLabels[o.status]}</h2><span>{new Date(o.created_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})}</span></div>
 <div className="grid gap-2 sm:grid-cols-2"><div><p>المستلم: {o.address_snapshot.recipient}</p><p>الهاتف: <bdi>{o.address_snapshot.phone}</bdi></p><p>{o.address_snapshot.region_name} · {o.address_snapshot.area_name}</p><p>{o.address_snapshot.details}</p></div><div><p>الدفع عند الاستلام</p><p>المنتجات: {o.quote.products_display} {o.currency_code}</p><p>التوصيل: {o.quote.delivery_display} {o.currency_code}</p><p className="font-bold">الإجمالي: {o.quote.total_display} {o.currency_code}</p><p>الإجمالي الأساسي: {o.quote.total_yer} ر.ي</p></div></div>
 <div className="grid gap-2">{o.customer_order_lines.map(l=><div key={l.variant_id} className="flex flex-wrap justify-between gap-2"><span>{l.product_name} · {l.variant_name} ({l.sku})</span><span>{l.quantity} × {o.quote.lines.find(x=>x.variant_id===l.variant_id)?.unit_display??'—'} {o.currency_code}</span></div>)}</div>
 {o.status!=='cancelled'&&<form action={updateOrder} className="grid gap-2"><input type="hidden" name="order_id" value={o.id}/><label className="flex items-center gap-2"><input type="checkbox" name="confirmed" value="yes" required/>راجعت بيانات الطلب وأؤكد العملية</label><div className="flex gap-2">{o.status==='pending_confirmation'&&<Button type="submit" name="action" value="confirm">تأكيد الطلب</Button>}<Button type="submit" name="action" value="cancel" variant="outline">إلغاء الطلب</Button></div></form>}
 </Card>)}
 <div className="flex gap-2">{page>0&&<Button asChild variant="outline"><Link href={href(page-1)}>السابق</Link></Button>}{data?.more&&<Button asChild variant="outline"><Link href={href(page+1)}>التالي</Link></Button>}</div>
 </AdminShell>;
}
