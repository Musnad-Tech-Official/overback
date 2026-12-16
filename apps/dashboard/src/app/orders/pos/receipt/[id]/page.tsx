import {Checkbox} from '../../../../../components/ui/checkbox';
import {Table,TableHeader,TableBody,TableRow,TableHead,TableCell} from '../../../../../components/ui/table';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from '../../../../../components/ui/card';
import {Badge} from '../../../../../components/ui/badge';
import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../../../lib/server-auth';
import {resolveStaffAccess} from '../../../../../lib/staff-access';
import {Button} from '../../../../../components/ui/button';
import {Notice} from '../../../../../components/ui/notice';
import {loadPosReceipt,loadPosReturnStatus,loadPosReturnLots} from '@overback/api';
import {idSchema,ledgerDisplay,ledgerMicros} from '@overback/validation';
import {PrintReceipt} from './print-receipt';
import {Input} from '../../../../../components/ui/input';
import {receiveReturn,payReturn,receivePartial} from './return-actions';
export const dynamic='force-dynamic';
export default async function ReceiptPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{result?:string}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','sales'].includes(access.role))redirect('/');
 if(process.env.OVERBACK_POS_ENABLED!=='true')redirect('/orders/pos');
 const key=idSchema.safeParse((await params).id);if(!key.success)notFound();
 let data:Awaited<ReturnType<typeof loadPosReceipt>>;
 try{data=await loadPosReceipt(client,key.data)}catch{return <main dir="rtl" className="mx-auto max-w-xl p-4"><Notice error>تعذر تحميل الفاتورة.</Notice><Button asChild variant="outline"><Link href="/orders/pos">العودة للسجل</Link></Button></main>}
 if(!data)notFound();
 const money=(v:bigint)=>ledgerDisplay(v);
 const returnsEnabled=process.env.OVERBACK_POS_RETURNS_ENABLED==='true',manage=['owner','admin'].includes(access.role),result=(await searchParams).result;
 const returned=returnsEnabled?await loadPosReturnStatus(client,key.data).catch(()=>null):null;
 const partialEnabled=returnsEnabled&&process.env.OVERBACK_POS_PARTIAL_RETURNS_ENABLED==='true';
 const lots=partialEnabled&&manage&&returned?.status==='none'?await loadPosReturnLots(client,key.data).catch(()=>null):null;
 return <main dir="rtl" className="mx-auto max-w-xl p-4 print:max-w-none print:p-0">
 <div className="mb-4 flex flex-wrap justify-between gap-2 print:hidden"><Button asChild variant="outline"><Link href="/orders/pos">العودة للسجل</Link></Button><PrintReceipt/></div>
 <article className="grid gap-4 rounded-xl border p-4 bg-white text-black print:border-none print:rounded-none print:p-2">
 <header className="text-center"><h1 className="text-2xl font-bold">أوفر باك</h1><p>إيصال بيع نقدي</p><p className="text-sm">{new Date(data.created_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})}</p></header>
 <div className="text-sm break-all">مرجع العملية: <bdi>{data.id}</bdi></div>
 <Table label="بنود الإيصال" className="w-full text-sm"><TableHeader><TableRow className="border-b"><TableHead scope="col" className="text-start py-2 text-black">الصنف</TableHead><TableHead scope="col" className="text-center text-black">الكمية</TableHead><TableHead scope="col" className="text-center text-black">السعر</TableHead><TableHead scope="col" className="text-center text-black">الإجمالي</TableHead></TableRow></TableHeader><TableBody>{data.lines.map(l=><TableRow className="border-b" key={l.variant_id}><TableHead scope="row" className="text-start py-2 text-black whitespace-normal">{l.product_name}<small className="block font-normal">{l.variant_name}</small></TableHead><TableCell className="text-center">{l.quantity}</TableCell><TableCell className="text-center"><bdi>{money(ledgerMicros(l.unit_display))}</bdi></TableCell><TableCell className="text-center"><bdi>{money(ledgerMicros(l.unit_display)*BigInt(l.quantity))}</bdi></TableCell></TableRow>)}</TableBody></Table>
 <div className="flex justify-between text-lg font-bold"><span>الإجمالي المدفوع</span><bdi>{money(ledgerMicros(data.amount))} {data.currency}</bdi></div><p className="text-sm">طريقة الدفع: نقداً</p><p className="text-center text-sm">شكراً لتسوقكم من أوفر باك</p>
 </article>{returnsEnabled&&<Card className="mt-4 grid gap-3 print:hidden"><CardHeader><CardTitle>مرتجع الفاتورة</CardTitle><CardDescription>فحص المنتجات أولًا، ثم رد النقد وفق حالة المرتجع.</CardDescription>{returned&&<Badge tone={returned.status==='refunded'?'success':returned.status==='received'?'warning':'neutral'}>{returned.status==='refunded'?'تم الاسترداد':returned.status==='received'?'بانتظار رد المبلغ':'لا يوجد مرتجع'}</Badge>}</CardHeader><CardContent className="grid gap-3">{result&&<Notice error={result==='failed'}>{result==='failed'?'تعذر تأكيد العملية. حدّث الفاتورة وتحقق قبل إعادة المحاولة.':'تم تسجيل العملية.'}</Notice>}{!returned?<Notice error>تعذر تحميل حالة المرتجع.</Notice>:<><Notice>{returned.status==='refunded'?'تم رد المبلغ النقدي':returned.status==='received'?'استلمت البضاعة؛ المبلغ بانتظار الرد':'لم يسجل مرتجع'}</Notice>{returned.return_id&&<p>مرجع المرتجع: <bdi>{returned.return_id}</bdi></p>}{manage&&returned.status==='none'&&<form action={receiveReturn} className="grid gap-2"><input type="hidden" name="sale" value={data.id}/><Notice>استلام كامل الفاتورة فقط. إذا كانت حالة القطع مختلطة فلا تستخدم هذا المسار.</Notice><label>ملاحظات الفحص<Input name="note" minLength={3} maxLength={500} required/></label><label><Checkbox name="confirmed" value="yes" required/> استلمت جميع المنتجات فعلياً وفحصتها</label><div className="flex flex-wrap gap-2"><Button type="submit" name="condition" value="restock">جميع القطع صالحة للبيع</Button><Button type="submit" name="condition" value="discard" variant="outline">جميع القطع غير صالحة للبيع</Button></div></form>}{partialEnabled&&manage&&returned.status==='none'&&<>{!lots?<Notice error>تعذر تحميل الدفعات الأصلية.</Notice>:<form action={receivePartial} className="grid gap-2"><h3 className="font-bold">إرجاع محدد الكميات أو مختلط الحالة</h3><input type="hidden" name="sale" value={data.id}/><Notice>حدد جميع القطع المستلمة ثم الصالح منها حسب الدفعة. الباقي غير صالح للبيع. المبلغ يحسب من الفاتورة الأصلية؛ طلب مرتجع واحد لكل فاتورة.</Notice>{data.lines.map(l=><label key={l.variant_id}>{l.product_name} — {l.variant_name} (حتى {l.quantity})<Input name={'variant:'+l.variant_id} type="number" min={0} max={l.quantity} defaultValue={0} required/></label>)}{lots.map(l=><label key={l.lot_id}>الصالح من الدفعة {l.lot_code} — {data.lines.find(x=>x.variant_id===l.variant_id)?.product_name}{l.expired?' (منتهية)':''}<Input name={'lot:'+l.lot_id} type="number" min={0} max={l.expired?0:l.quantity} defaultValue={0} required/></label>)}<label>ملاحظات الفحص<Input name="note" required minLength={3} maxLength={500}/></label><label><Checkbox name="confirmed" value="yes" required/> أؤكد استلام وفحص جميع الكميات المحددة</label><Button type="submit">تسجيل المرتجع</Button></form>}</>}{manage&&returned.status==='received'&&<form action={payReturn} className="grid gap-2"><input type="hidden" name="sale" value={data.id}/><Notice>رد {returned.amount} {returned.currency} من الصندوق الأصلي: {returned.cash_label}. لا تسجل العملية إلا بعد صرف النقد فعلياً.</Notice><label>ملاحظات الصرف<Input name="note" minLength={3} maxLength={500} required/></label><label><Checkbox name="confirmed" value="yes" required/> دفعت مبلغ الاسترداد المحدد فعلياً</label><Button type="submit">تسجيل رد النقد</Button></form>}</>}</CardContent></Card>}</main>
}
