import Link from '../../../../components/ui/pending-link';
import {PageToolbar} from '../../../../components/page-toolbar';
import {ArrowRight} from 'lucide-react';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../../../components/admin-shell';
import {Button} from '../../../../components/ui/button';
import {Suspense} from 'react';
import {ModuleLoading} from '../../../../components/module-loading';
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
 return <AdminShell title="إنشاء طلب يدوي" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='sales'} inventory={access.role!=='sales'} orders active="orders">
 <PageToolbar title="طلب جديد" description="سجّل بيانات العميل والمنتجات والتوصيل."><Button asChild size="sm" variant="outline"><Link href="/orders"><ArrowRight aria-hidden="true"/>العودة للطلبات</Link></Button></PageToolbar>
 <Suspense key={access.userId} fallback={<ModuleLoading/>}><ManualOrderBody client={client} userId={access.userId}/></Suspense>
 </AdminShell>
}

async function ManualOrderBody({client,userId}:{client:Awaited<ReturnType<typeof serverAuth>>;userId:string}){
 const data=await Promise.all([loadCatalogMeta(client,new AbortController().signal),loadManualDeliveryAreas(client),loadPosCashOptions(client)]).catch(()=>null);
 return <>{!data?<Notice error>تعذر تحميل بيانات الطلب.</Notice>:!data[2].enabled?<Notice>يجب اعتماد المحاسبة قبل استقبال الطلبات.</Notice>:data[1].truncated||data[2].truncated?<Notice error>تجاوزت إعدادات المناطق أو الصناديق الحد المدعوم. راجع الإدارة.</Notice>:<ManualOrderForm key={userId} userId={userId} regions={data[0].regions} currencies={data[0].currencies} cashCurrencies={data[2].accounts.map(a=>a.currency_code)} transfersEnabled={process.env.OVERBACK_MANUAL_TRANSFERS_ENABLED==='true'} areas={data[1].rows}/>}</>;
}
