'use client';
import {useState} from 'react';
import {Button} from '../../components/ui/button';
import {Input} from '../../components/ui/input';
import {Select} from '../../components/ui/select';
import {postReceipt} from './actions';
export function ReceiptForm({requestId,suppliers,variants}:{requestId:string;suppliers:{id:string;name:string}[];variants:{id:string;name:string}[]}){
 const [ids,setIds]=useState([0]),[next,setNext]=useState(1);
 return <form action={postReceipt} className="grid gap-4"><input type="hidden" name="request_id" value={requestId}/>
 <div className="grid gap-3 sm:grid-cols-2"><label>المورد<Select name="supplier_id" required defaultValue=""><option value="" disabled>اختر المورد</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</Select></label><label>رقم فاتورة المورد<Input name="supplier_reference" required maxLength={120}/></label></div>
 {ids.map((id,index)=><div key={id} className="grid gap-3 rounded-xl border border-[var(--border)] p-3"><div className="flex items-center justify-between"><strong>بند {index+1}</strong>{ids.length>1&&<Button type="button" variant="outline" onClick={()=>setIds(v=>v.filter(x=>x!==id))}>إزالة</Button>}</div><div className="grid gap-3 sm:grid-cols-2"><label>متغير المنتج<Select name="variant_id" required defaultValue=""><option value="" disabled>اختر المتغير</option>{variants.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</Select></label><label>رقم الدفعة<Input name="lot_code" maxLength={100} required/></label><label>الكمية<Input name="quantity" inputMode="numeric" pattern="[1-9][0-9]{0,6}" required dir="ltr"/></label><label>تكلفة الوحدة بالريال اليمني<Input name="unit_cost_yer" inputMode="decimal" required maxLength={17} dir="ltr"/></label><label>انتهاء الصلاحية (اختياري)<Input name="expires_on" type="date" dir="ltr"/></label></div></div>)}
 <Button type="button" variant="outline" disabled={ids.length>=50} onClick={()=>{setIds(v=>[...v,next]);setNext(n=>n+1)}}>إضافة بند</Button><p className="text-sm">الاستلام يثبت الكمية والتكلفة في المخزون، وليس سداد فاتورة المورد. تحقق من البنود قبل التأكيد.</p><Button type="submit">تأكيد استلام المشتريات</Button></form>;
}
