'use client';
import {useState} from 'react';
import {Plus} from 'lucide-react';
import {Button} from '../../components/ui/button';
import {Card,CardHeader,CardTitle,CardContent} from '../../components/ui/card';
import {Input} from '../../components/ui/input';
import {Notice} from '../../components/ui/notice';
import {ReceiptLookup} from './receipt-lookup';
import {PurchaseLine,PurchaseTotal} from './purchase-line';
import {postReceipt} from './actions';
export function ReceiptForm({requestId,initialVariant=null}:{requestId:string;initialVariant?:{id:string;name:string}|null}){
 const [ids,setIds]=useState([0]),[next,setNext]=useState(1),[totals,setTotals]=useState<Record<number,bigint|null>>({}),[variants,setVariants]=useState<Record<number,string>>({0:initialVariant?.id??''}),[supplier,setSupplier]=useState(''),[reference,setReference]=useState('');
 const ready=!!supplier&&!!reference.trim()&&ids.every(id=>!!variants[id]&&typeof totals[id]==='bigint');
 return <form action={postReceipt} className="grid gap-4" onSubmit={e=>{if(!ready)e.preventDefault()}}><input type="hidden" name="request_id" value={requestId}/>
 <Card><CardHeader><CardTitle>بيانات فاتورة المورد</CardTitle></CardHeader><CardContent className="grid gap-3 sm:grid-cols-2"><ReceiptLookup kind="supplier" name="supplier_id" label="المورد" onSelectionChange={setSupplier}/><label>رقم فاتورة المورد<Input name="supplier_reference" required maxLength={120} value={reference} onChange={e=>setReference(e.target.value)}/></label></CardContent></Card>
 {ids.map((id,index)=><PurchaseLine key={id} index={index} mode="receipt" initialVariant={id===0?initialVariant:null} lotCode={'LOT-'+requestId+'-'+(id+1)} onVariant={variant=>setVariants(v=>({...v,[id]:variant}))} onAmount={amount=>setTotals(t=>({...t,[id]:amount}))} onRemove={ids.length>1?()=>setIds(v=>v.filter(x=>x!==id)):undefined}/>)}
 <Button type="button" size="sm" variant="outline" className="w-fit" disabled={ids.length>=50} onClick={()=>{setIds(v=>[...v,next]);setNext(n=>n+1)}}><Plus aria-hidden="true"/>إضافة بند</Button>
 <PurchaseTotal ids={ids} totals={totals}/><Notice>الاستلام يثبت الكمية والتكلفة في المخزون، وليس سداد فاتورة المورد. تحقق من البنود قبل التأكيد.</Notice><Button type="submit" disabled={!ready} pendingLabel="جارٍ تسجيل الاستلام…">تأكيد استلام المشتريات</Button></form>;
}
