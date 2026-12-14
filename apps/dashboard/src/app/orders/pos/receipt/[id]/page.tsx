import {Checkbox} from '../../../../../components/ui/checkbox';
import {Table,TableHeader,TableBody,TableRow,TableHead,TableCell} from '../../../../../components/ui/table';
import {Card,CardHeader,CardTitle,CardDescription} from '../../../../../components/ui/card';
import {Badge} from '../../../../../components/ui/badge';
import {PageToolbar} from '../../../../../components/page-toolbar';
import {AdminShell} from '../../../../../components/admin-shell';
import {OperationDialog} from '../../../../../components/operation-dialog';
import {ArrowRight,ReceiptText,Wallet} from 'lucide-react';
import Link from '../../../../../components/ui/pending-link';
import {notFound,redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../../../lib/staff-access';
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
 const shell={title:'فاتورة نقطة البيع',roleLabel:staffRoleLabels[access.role],owner:access.role==='owner',catalog:access.role!=='sales',inventory:access.role!=='sales',orders:true,active:'orders' as const};
 let data:Awaited<ReturnType<typeof loadPosReceipt>>;
 try{data=await loadPosReceipt(client,key.data)}catch{return <AdminShell {...shell}><PageToolbar title="الفاتورة"><Button asChild size="sm" variant="outline"><Link href="/orders/pos">العودة للسجل</Link></Button></PageToolbar><Notice error>تعذر تحميل الفاتورة.</Notice><Button asChild variant="outline" size="sm" className="w-fit"><a href={'/orders/pos/receipt/'+key.data}>إعادة المحاولة</a></Button></AdminShell>}
 if(!data)notFound();
 const money=(v:bigint)=>ledgerDisplay(v);
 const returnsEnabled=process.env.OVERBACK_POS_RETURNS_ENABLED==='true',manage=['owner','admin'].includes(access.role),result=(await searchParams).result;
 const returned=returnsEnabled?await loadPosReturnStatus(client,key.data).catch(()=>null):null;
 const partialEnabled=returnsEnabled&&process.env.OVERBACK_POS_PARTIAL_RETURNS_ENABLED==='true';
 const lots=partialEnabled&&manage&&returned?.status==='none'?await loadPosReturnLots(client,key.data).catch(()=>null):null;
 return <AdminShell {...shell}>
 <PageToolbar title={'فاتورة '+data.id.slice(0,8)} description="عرض الفاتورة النقدية وإعادة طباعتها."><Button asChild size="sm" variant="outline"><Link href="/orders/pos"><ArrowRight aria-hidden="true"/>العودة للسجل</Link></Button><PrintReceipt/></PageToolbar>
 <div className="ob-pos-receipt-layout grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
 <article id="pos-print-receipt" aria-label="الإيصال النقدي" className="ob-pos-receipt grid min-w-0 content-start gap-4 rounded-xl border border-slate-200 bg-white p-4 text-black sm:p-6">
 <header className="grid justify-items-center gap-1 text-center"><ReceiptText aria-hidden="true" className="size-7"/><h2 className="text-2xl font-bold">أوفر باك</h2><p>إيصال بيع نقدي</p><p className="text-sm">{new Date(data.created_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})}</p></header>
 <div className="text-sm break-all">مرجع العملية: <bdi>{data.id}</bdi></div>
 <Table label="بنود الإيصال" className="w-full text-sm"><TableHeader><TableRow>{['الصنف','الكمية','السعر','الإجمالي'].map(label=><TableHead key={label} scope="col">{label}</TableHead>)}</TableRow></TableHeader><TableBody>{data.lines.map(l=><TableRow key={l.variant_id}><TableCell className="whitespace-normal break-words">{l.product_name}<small className="block font-normal">{l.variant_name}</small></TableCell><TableCell>{l.quantity}</TableCell><TableCell><bdi>{money(ledgerMicros(l.unit_display))}</bdi></TableCell><TableCell><bdi>{money(ledgerMicros(l.unit_display)*BigInt(l.quantity))}</bdi></TableCell></TableRow>)}</TableBody></Table>
 <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-300 pt-3 text-lg font-bold"><span>الإجمالي المدفوع</span><bdi>{money(ledgerMicros(data.amount))} {data.currency}</bdi></div><p className="text-sm">طريقة الدفع: نقداً</p><p className="text-center text-sm">شكراً لتسوقكم من أوفر باك</p>
 </article><div className="grid content-start gap-3 print:hidden"><Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Wallet aria-hidden="true" className="size-5"/>ملخص البيع</CardTitle><CardDescription>الفاتورة الأصلية المحفوظة</CardDescription></CardHeader><Badge tone="success">بيع نقدي مسجل</Badge><div className="flex flex-wrap justify-between gap-2"><span>الإجمالي المدفوع</span><bdi className="font-bold">{money(ledgerMicros(data.amount))} {data.currency}</bdi></div></Card>{returnsEnabled&&<Card className="grid gap-3"><CardHeader><CardTitle className="text-base">مرتجع الفاتورة</CardTitle><CardDescription>الاستلام الفعلي للبضاعة ورد النقد عمليتان منفصلتان.</CardDescription></CardHeader>{result&&<Notice error={result==='failed'}>{result==='failed'?'تعذر تأكيد العملية. حدّث الفاتورة وتحقق قبل إعادة المحاولة.':'تم تسجيل العملية.'}</Notice>}{!returned?<Notice error>تعذر تحميل حالة المرتجع.</Notice>:<><Badge tone={returned.status==='refunded'?'success':returned.status==='received'?'warning':'neutral'}>{returned.status==='refunded'?'تم رد المبلغ النقدي':returned.status==='received'?'استلمت البضاعة؛ المبلغ بانتظار الرد':'لم يسجل مرتجع'}</Badge>{returned.return_id&&<p>مرجع المرتجع: <bdi>{returned.return_id}</bdi></p>}{manage&&returned.status==='none'&&<OperationDialog label="إرجاع كامل الفاتورة"><form action={receiveReturn} className="grid gap-2"><input type="hidden" name="sale" value={data.id}/><Notice>استلام كامل الفاتورة فقط. إذا كانت حالة القطع مختلطة فلا تستخدم هذا المسار.</Notice><label>ملاحظات الفحص<Input name="note" minLength={3} maxLength={500} required/></label><label><Checkbox name="confirmed" value="yes" required/> استلمت جميع المنتجات فعلياً وفحصتها</label><div className="flex flex-wrap gap-2"><Button type="submit" name="condition" value="restock">جميع القطع صالحة للبيع</Button><Button type="submit" name="condition" value="discard" variant="outline">جميع القطع غير صالحة للبيع</Button></div></form></OperationDialog>}{partialEnabled&&manage&&returned.status==='none'&&<>{!lots?<Notice error>تعذر تحميل الدفعات الأصلية.</Notice>:<OperationDialog label="إرجاع جزء من الفاتورة أو حالة مختلطة"><form action={receivePartial} className="grid gap-2"><h3 className="font-bold">إرجاع محدد الكميات أو مختلط الحالة</h3><input type="hidden" name="sale" value={data.id}/><Notice>حدد جميع القطع المستلمة ثم الصالح منها حسب الدفعة. الباقي غير صالح للبيع. المبلغ يحسب من الفاتورة الأصلية؛ طلب مرتجع واحد لكل فاتورة.</Notice>{data.lines.map(l=><label key={l.variant_id}>{l.product_name} — {l.variant_name} (حتى {l.quantity})<Input name={'variant:'+l.variant_id} type="number" min={0} max={l.quantity} defaultValue={0} required/></label>)}{lots.map(l=><label key={l.lot_id}>الصالح من الدفعة {l.lot_code} — {data.lines.find(x=>x.variant_id===l.variant_id)?.product_name}{l.expired?' (منتهية)':''}<Input name={'lot:'+l.lot_id} type="number" min={0} max={l.expired?0:l.quantity} defaultValue={0} required/></label>)}<label>ملاحظات الفحص<Input name="note" required minLength={3} maxLength={500}/></label><label><Checkbox name="confirmed" value="yes" required/> أؤكد استلام وفحص جميع الكميات المحددة</label><Button type="submit">تسجيل المرتجع</Button></form></OperationDialog>}</>}{manage&&returned.status==='received'&&<OperationDialog label="رد المبلغ النقدي"><form action={payReturn} className="grid gap-2"><input type="hidden" name="sale" value={data.id}/><Notice>رد {returned.amount} {returned.currency} من الصندوق الأصلي: {returned.cash_label}. لا تسجل العملية إلا بعد صرف النقد فعلياً.</Notice><label>ملاحظات الصرف<Input name="note" minLength={3} maxLength={500} required/></label><label><Checkbox name="confirmed" value="yes" required/> دفعت مبلغ الاسترداد المحدد فعلياً</label><Button type="submit">تسجيل رد النقد</Button></form></OperationDialog>}</>}</Card>}</div></div></AdminShell>
}
