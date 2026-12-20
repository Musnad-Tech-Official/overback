'use client';
import {startTransition,useActionState,useState} from 'react';
import {Plus} from 'lucide-react';
import {Button} from '../../components/ui/button';
import {Card,CardHeader,CardTitle,CardContent} from '../../components/ui/card';
import {Input} from '../../components/ui/input';
import {Notice} from '../../components/ui/notice';
import {ReceiptLookup} from './receipt-lookup';
import {PurchaseLine,PurchaseTotal} from './purchase-line';
import {postReceipt,type ReceiptSubmissionState} from './actions';
const receiptErrors:Record<NonNullable<ReceiptSubmissionState>,string>={
 invalid:'راجع المورد ورقم الفاتورة والكمية والتكلفة. تأكد من أن الدفعة غير منتهية الصلاحية وأن رقمها لا يتكرر للصنف نفسه.',
 duplicate:'رقم الفاتورة أو رقم الدفعة مستخدم بالفعل. راجع سجل الاستلام ثم صحّح الرقم إذا كان مكرراً بالخطأ.',
 'request-conflict':'سبق استخدام مرجع الحفظ لهذه العملية ببيانات مختلفة. راجع سجل الاستلام قبل بدء عملية جديدة.',
 'record-unavailable':'المورد أو أحد خيارات المنتجات لم يعد متاحاً. غيّر الاختيار قبل إعادة المحاولة.',
 failed:'تعذر تأكيد الحفظ. أعد المحاولة بنفس البيانات أولاً أو راجع سجل الاستلام؛ قد يكون الحفظ تم قبل انقطاع الاتصال.',
};
export function ReceiptForm({requestId,initialVariant=null}:{requestId:string;initialVariant?:{id:string;name:string}|null}){
 const [stableRequestId]=useState(requestId);
 const [error,submit,pending]=useActionState(postReceipt,null);
 const [ids,setIds]=useState([0]),[next,setNext]=useState(1),[totals,setTotals]=useState<Record<number,bigint|null>>({}),[variants,setVariants]=useState<Record<number,string>>({0:initialVariant?.id??''}),[supplier,setSupplier]=useState(''),[reference,setReference]=useState('');
 const ready=!!supplier&&!!reference.trim()&&ids.every(id=>!!variants[id]&&typeof totals[id]==='bigint');
 // Invoke the server action explicitly: React's automatic form reset would also reset native selects on a returned error.
 return <form className="grid gap-4" aria-busy={pending} onSubmit={e=>{
  e.preventDefault();
  if(!ready||pending||error==='request-conflict')return;
  const data=new FormData(e.currentTarget);
  startTransition(()=>submit(data));
 }}><input type="hidden" name="request_id" value={stableRequestId}/>
 <fieldset disabled={pending} className="grid min-w-0 gap-4">
 <Card><CardHeader><CardTitle>بيانات فاتورة المورد</CardTitle></CardHeader><CardContent className="grid gap-3 sm:grid-cols-2"><ReceiptLookup kind="supplier" name="supplier_id" label="المورد" onSelectionChange={setSupplier}/><label>رقم فاتورة المورد<Input name="supplier_reference" required maxLength={120} value={reference} onChange={e=>setReference(e.target.value)}/></label></CardContent></Card>
 {ids.map((id,index)=><PurchaseLine key={id} index={index} mode="receipt" initialVariant={id===0?initialVariant:null} lotCode={'LOT-'+stableRequestId+'-'+(id+1)} onVariant={variant=>setVariants(v=>({...v,[id]:variant}))} onAmount={amount=>setTotals(t=>({...t,[id]:amount}))} onRemove={ids.length>1?()=>setIds(v=>v.filter(x=>x!==id)):undefined}/>)}
 <Button type="button" size="sm" variant="outline" className="w-fit" disabled={ids.length>=50} onClick={()=>{setIds(v=>[...v,next]);setNext(n=>n+1)}}><Plus aria-hidden="true"/>إضافة بند</Button>
 <PurchaseTotal ids={ids} totals={totals}/><Notice>يثبت الاستلام الكمية والتكلفة. يُسجّل سداد المورد بشكل منفصل.</Notice>{error&&<Notice error>{receiptErrors[error]}</Notice>}<div className="ob-receipt-submit">{!ready&&<p className="text-sm text-muted-foreground" role="status">{!supplier?'اختر المورد للمتابعة.':!reference.trim()?'أدخل رقم فاتورة المورد.':'أكمل الصنف والكمية وتكلفة الوحدة لكل بند.'}</p>}<Button type="submit" disabled={!ready||pending||error==='request-conflict'} pendingLabel="جارٍ تسجيل الاستلام…">تأكيد استلام المشتريات</Button></div></fieldset></form>;
}
