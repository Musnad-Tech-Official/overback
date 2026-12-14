import Link from '../../../../components/ui/pending-link';
import {PageToolbar} from '../../../../components/page-toolbar';
import {ArrowRight} from 'lucide-react';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../../../components/admin-shell';
import {Button} from '../../../../components/ui/button';
import {Notice} from '../../../../components/ui/notice';
import {serverAuth,hasAuthConfig} from '../../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../../lib/staff-access';
import {loadCatalogMeta,loadPosCashOptions} from '@overback/api';
import {Cashier} from './cashier';
export const dynamic='force-dynamic';
export default async function NewPosPage(){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','sales'].includes(access.role))redirect('/');
 if(process.env.OVERBACK_POS_ENABLED!=='true')redirect('/orders/pos');
 const data=await Promise.all([loadCatalogMeta(client,new AbortController().signal),loadPosCashOptions(client)]).catch(()=>null);
 return <AdminShell title="الكاشير" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='sales'} inventory={access.role!=='sales'} orders active="orders">
 <PageToolbar title="بيع جديد" description="ابحث عن المنتج أو امسح الباركود، ثم أتمم البيع."><Button asChild size="sm" variant="outline"><Link href="/orders/pos"><ArrowRight aria-hidden="true"/>سجل المبيعات</Link></Button></PageToolbar>
 {!data?<Notice error>تعذر تحميل إعدادات الكاشير. أعد تحميل الصفحة.</Notice>:!data[1].enabled?<Notice>يجب اعتماد المحاسبة قبل البيع.</Notice>:data[1].truncated?<Notice error>عدد الصناديق يتجاوز الحد المدعوم. راجع الإدارة.</Notice>:<Cashier key={access.userId} userId={access.userId} regions={data[0].regions} currencies={data[0].currencies} accounts={data[1].accounts}/>}
 </AdminShell>
}
