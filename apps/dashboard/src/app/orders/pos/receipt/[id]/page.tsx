import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../../../lib/server-auth';
import {resolveStaffAccess} from '../../../../../lib/staff-access';
import {Button} from '../../../../../components/ui/button';
import {Notice} from '../../../../../components/ui/notice';
import {loadPosReceipt} from '@overback/api';
import {idSchema,ledgerDisplay,ledgerMicros} from '@overback/validation';
import {PrintReceipt} from './print-receipt';
export const dynamic='force-dynamic';
export default async function ReceiptPage({params}:{params:Promise<{id:string}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','sales'].includes(access.role))redirect('/');
 if(process.env.OVERBACK_POS_ENABLED!=='true')redirect('/orders/pos');
 const key=idSchema.safeParse((await params).id);if(!key.success)notFound();
 let data:Awaited<ReturnType<typeof loadPosReceipt>>;
 try{data=await loadPosReceipt(client,key.data)}catch{return <main dir="rtl" className="mx-auto max-w-xl p-4"><Notice error>تعذر تحميل الفاتورة.</Notice><Button asChild variant="outline"><Link href="/orders/pos">العودة للسجل</Link></Button></main>}
 if(!data)notFound();
 const money=(v:bigint)=>ledgerDisplay(v);
 return <main dir="rtl" className="mx-auto max-w-xl p-4 print:max-w-none print:p-0">
 <div className="mb-4 flex flex-wrap justify-between gap-2 print:hidden"><Button asChild variant="outline"><Link href="/orders/pos">العودة للسجل</Link></Button><PrintReceipt/></div>
 <article className="grid gap-4 rounded-xl border p-4 bg-white text-black print:border-none print:rounded-none print:p-2">
 <header className="text-center"><h1 className="text-2xl font-bold">أوفر باك</h1><p>إيصال بيع نقدي</p><p className="text-sm">{new Date(data.created_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})}</p></header>
 <div className="text-sm break-all">مرجع العملية: <bdi>{data.id}</bdi></div>
 <table className="w-full text-sm"><thead><tr className="border-b"><th scope="col" className="text-start py-2">الصنف</th><th scope="col">الكمية</th><th scope="col">السعر</th><th scope="col">الإجمالي</th></tr></thead><tbody>{data.lines.map(l=><tr className="border-b" key={l.variant_id}><th scope="row" className="text-start py-2">{l.product_name}<small className="block font-normal">{l.variant_name}</small></th><td className="text-center">{l.quantity}</td><td className="text-center"><bdi>{money(ledgerMicros(l.unit_display))}</bdi></td><td className="text-center"><bdi>{money(ledgerMicros(l.unit_display)*BigInt(l.quantity))}</bdi></td></tr>)}</tbody></table>
 <div className="flex justify-between text-lg font-bold"><span>الإجمالي المدفوع</span><bdi>{money(ledgerMicros(data.amount))} {data.currency}</bdi></div><p className="text-sm">طريقة الدفع: نقداً</p><p className="text-center text-sm">شكراً لتسوقكم من أوفر باك</p>
 </article></main>
}
