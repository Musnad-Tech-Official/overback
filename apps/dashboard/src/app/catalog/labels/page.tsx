import {redirect} from 'next/navigation';
import Link from '../../../components/ui/pending-link';
import {Button} from '../../../components/ui/button';
import {hasAuthConfig,serverAuth} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {idSchema} from '@overback/validation';
import {BarcodePrint} from './print';
export const dynamic='force-dynamic';
export default async function Labels({searchParams}:{searchParams:Promise<{variant?:string}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin'].includes(access.role))redirect('/');
 const p=await searchParams,id=idSchema.safeParse(p.variant);
 if(!id.success)redirect('/catalog?section=variants');
 const {data,error}=await client.from('catalog_variants').select('id,name_ar,sku,barcode,active').eq('id',id.data).maybeSingle();
 return <main className="label-print-page"><div className="label-print-controls"><Button asChild variant="outline"><Link href="/catalog?section=variants">العودة إلى المتغيرات</Link></Button><h1>طباعة ملصقات المنتج</h1></div>{error||!data?<p role="alert">تعذر تحميل المتغير.</p>:<BarcodePrint name={data.name_ar} sku={data.sku} barcode={data.barcode} active={data.active}/>}</main>;
}
