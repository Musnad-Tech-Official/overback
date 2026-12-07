
'use client';
import {useState} from 'react';
import {Button} from '../../../components/ui/button';
import {Input} from '../../../components/ui/input';
import {Select} from '../../../components/ui/select';
import {createPlan} from './actions';
type Option={id:string;name:string};
export function PlanForm({id,suppliers,variants}:{id:string;suppliers:Option[];variants:Option[]}){
 const [rows,setRows]=useState([0]),[next,setNext]=useState(1);
 return <form action={createPlan} className="grid gap-3"><input type="hidden" name="id" value={id}/><label>المورد<Select name="supplier" required defaultValue=""><option value="" disabled>اختر المورد</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</Select></label><label>ملاحظات<Input name="note" maxLength={500}/></label>
 {rows.map((r,i)=><div key={r} className="grid gap-2 rounded-xl border p-3"><strong>البند {i+1}</strong><label>المتغير<Select name="variant_id" required defaultValue=""><option value="" disabled>اختر المتغير</option>{variants.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</Select></label><label>الكمية<Input name="quantity" inputMode="numeric" required dir="ltr"/></label><label>تكلفة الوحدة المتوقعة (ر.ي)<Input name="unit_cost_yer" inputMode="decimal" maxLength={17} required dir="ltr"/></label>{rows.length>1&&<Button type="button" variant="outline" onClick={()=>setRows(x=>x.filter(n=>n!==r))}>إزالة</Button>}</div>)}
 <Button type="button" variant="outline" disabled={rows.length>=50} onClick={()=>{setRows(x=>[...x,next]);setNext(n=>n+1)}}>إضافة بند</Button><Button type="submit" pendingLabel="جارٍ الحفظ…">حفظ أمر شراء مسودة</Button></form>;
}
