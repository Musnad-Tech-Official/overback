import Link from '../../../../../components/ui/pending-link';
import {PageToolbar} from '../../../../../components/page-toolbar';
import {ArrowRight} from 'lucide-react';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../../../../components/admin-shell';
import {Button} from '../../../../../components/ui/button';
import {Notice} from '../../../../../components/ui/notice';
import {serverAuth,hasAuthConfig} from '../../../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../../../lib/staff-access';
import {idSchema} from '@overback/validation';
import {manualReceiptPresent} from '@overback/api';
import {ReceiptForm} from './receipt-form';
export const dynamic='force-dynamic';
export default async function ReceiptPage({params}:{params:Promise<{id:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_MANUAL_ORDERS_ENABLED!=='true'||process.env.OVERBACK_MANUAL_TRANSFERS_ENABLED!=='true')redirect('/orders');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','sales'].includes(access.role))redirect('/');
 const id=idSchema.safeParse((await params).id);if(!id.success)redirect('/orders');
 const present=await manualReceiptPresent(client,id.data).catch(()=>null);
 return <AdminShell title="إيصال التحويل" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='sales'} inventory={access.role!=='sales'} orders active="orders">
 <PageToolbar title="إرفاق إيصال التحويل" description="أرفق إثبات التحويل لإرساله إلى المحاسب."><Button asChild size="sm" variant="outline"><Link href={'/orders?order='+id.data}><ArrowRight aria-hidden="true"/>العودة للطلب</Link></Button></PageToolbar>
 {present===null?<Notice error>لا يمكن إرفاق إيصال لهذا الطلب أو لا تملك الصلاحية.</Notice>:<ReceiptForm id={id.data} initialPresent={present}/>}
 </AdminShell>
}
