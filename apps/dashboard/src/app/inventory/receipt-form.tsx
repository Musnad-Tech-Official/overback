'use client';
import {useState} from 'react';
import {Plus,Trash2} from 'lucide-react';
import {Button} from '../../components/ui/button';
import {Input} from '../../components/ui/input';
import {ReceiptLookup} from './receipt-lookup';
import {postReceipt} from './actions';
export function ReceiptForm({requestId,initialVariant=null}:{requestId:string;initialVariant?:{id:string;name:string}|null}){
 const [ids,setIds]=useState([0]),[next,setNext]=useState(1);
 return <form action={postReceipt} className="grid gap-4"><input type="hidden" name="request_id" value={requestId}/>
 <div className="grid gap-3 sm:grid-cols-2"><ReceiptLookup kind="supplier" name="supplier_id" label="المورد"/><label>رقم فاتورة المورد<Input name="supplier_reference" required maxLength={120}/></label></div>
 {ids.map((id,index)=><div key={id} className="grid gap-3 rounded-xl border border-[var(--border)] p-3"><div className="flex items-center justify-between"><strong>بند {index+1}</strong>{ids.length>1&&<Button type="button" variant="outline" onClick={()=>setIds(v=>v.filter(x=>x!==id))}><Trash2 aria-hidden="true"/>إزالة</Button>}</div><div className="grid gap-3 sm:grid-cols-2"><ReceiptLookup kind="variant" name="variant_id" label="متغير المنتج" initial={id===0?initialVariant:null}/><div className="grid gap-1"><label>رقم الدفعة<Input name="lot_code" defaultValue={'LOT-'+requestId+'-'+(id+1)} maxLength={100} required dir="ltr"/></label><small className="text-muted-foreground">رقم مقترح تلقائيًا، ويمكن استبداله برقم دفعة المورد.</small></div><label>الكمية<Input name="quantity" inputMode="numeric" pattern="[1-9][0-9]{0,6}" required dir="ltr"/></label><label>تكلفة الوحدة بالريال اليمني<Input name="unit_cost_yer" inputMode="decimal" required maxLength={17} dir="ltr"/></label><label>انتهاء الصلاحية (اختياري)<Input name="expires_on" type="date" dir="ltr"/></label></div></div>)}
 <Button type="button" variant="outline" disabled={ids.length>=50} onClick={()=>{setIds(v=>[...v,next]);setNext(n=>n+1)}}><Plus aria-hidden="true"/>إضافة بند</Button><p className="text-sm">الاستلام يثبت الكمية والتكلفة في المخزون، وليس سداد فاتورة المورد. تحقق من البنود قبل التأكيد.</p><Button type="submit" pendingLabel="جارٍ تسجيل الاستلام…">تأكيد استلام المشتريات</Button></form>;
}
