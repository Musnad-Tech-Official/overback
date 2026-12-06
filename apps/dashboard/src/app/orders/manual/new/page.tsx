import Link from 'next/link';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../../../components/admin-shell';
import {Button} from '../../../../components/ui/button';
import {Notice} from '../../../../components/ui/notice';
import {serverAuth,hasAuthConfig} from '../../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../../lib/staff-access';
import {loadCatalogMeta,loadManualDeliveryAreas,loadPosCashOptions} from '@overback/api';
import {ManualOrderForm} from './manual-order-form';
export const dynamic='force-dynamic';
export default async function NewManualOrder(){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','sales'].includes(access.role))redirect('/');
 if(process.env.OVERBACK_MANUAL_ORDERS_ENABLED!=='true')redirect('/orders');
 const data=await Promise.all([loadCatalogMeta(client,new AbortController().signal),loadManualDeliveryAreas(client),loadPosCashOptions(client)]).catch(()=>null);
 return <AdminShell title="إنشاء طلب يدوي" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='sales'} inventory={access.role!=='sales'} orders active="orders">
 <nav className="module-tabs"><Button asChild variant="outline"><Link href="/orders">العودة للطلبات</Link></Button></nav>
 {!data?<Notice error>تعذر تحميل بيانات الطلب.</Notice>:!data[2].enabled?<Notice>يجب اعتماد المحاسبة قبل استقبال الطلبات.</Notice>:data[1].truncated||data[2].truncated?<Notice error>تجاوزت إعدادات المناطق أو الصناديق الحد المدعوم. راجع الإدارة.</Notice>:<ManualOrderForm key={access.userId} userId={access.userId} regions={data[0].regions} currencies={data[0].currencies.filter(c=>data[2].accounts.some(a=>a.currency_code===c.code))} areas={data[1].rows}/>}
 </AdminShell>
}
