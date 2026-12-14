
'use client';
import {useState} from 'react';
import {Button} from '../../../components/ui/button';
import {Input} from '../../../components/ui/input';
import {Textarea} from '../../../components/ui/textarea';
import {Plus} from 'lucide-react';
import {ReceiptLookup} from '../receipt-lookup';
import {createPlan} from './actions';
export function PlanForm({id}:{id:string}){
 const [rows,setRows]=useState([0]),[next,setNext]=useState(1);
 return <form action={createPlan} className="grid gap-3"><input type="hidden" name="id" value={id}/><ReceiptLookup kind="supplier" name="supplier" label="المورد"/><label>ملاحظات (اختياري)<Textarea name="note" rows={2} maxLength={500}/></label>
 {rows.map((r,i)=><div key={r} className="grid gap-2 rounded-xl border p-3"><strong>البند {i+1}</strong><ReceiptLookup kind="variant" name="variant_id" label={"متغير المنتج للبند "+(i+1)}/><label>الكمية<Input name="quantity" inputMode="numeric" required dir="ltr"/></label><label>تكلفة الوحدة المتوقعة (ر.ي)<Input name="unit_cost_yer" inputMode="decimal" maxLength={17} required dir="ltr"/></label>{rows.length>1&&<Button type="button" variant="outline" onClick={()=>setRows(x=>x.filter(n=>n!==r))}>إزالة</Button>}</div>)}
 <Button type="button" variant="outline" disabled={rows.length>=50} onClick={()=>{setRows(x=>[...x,next]);setNext(n=>n+1)}}><Plus aria-hidden="true"/>إضافة بند</Button><Button type="submit" pendingLabel="جارٍ الحفظ…">حفظ أمر شراء مسودة</Button></form>;
}
