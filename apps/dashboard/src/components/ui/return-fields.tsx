'use client';
import {useState} from 'react';
import {Button} from './button';
import {Input} from './input';
const reasons=['منتج تالف','منتج غير مطابق','منتج ناقص','رغبة العميل'] as const;
export function ReturnReason(){
 const [note,setNote]=useState('');
 return <div className="grid gap-2"><span className="font-bold">سبب الإرجاع</span><div className="flex flex-wrap gap-2" role="group" aria-label="أسباب شائعة">{reasons.map(reason=><Button key={reason} type="button" variant={note===reason?'default':'outline'} aria-pressed={note===reason} onClick={()=>setNote(reason)}>{reason}</Button>)}</div><label>السبب أو التفاصيل<Input name="note" placeholder="اختر سبباً أو اكتب التفاصيل" required minLength={3} maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label></div>;
}
export function ReturnQuantity({id,label,max}:{id:string;label:string;max:number}){
 const [value,setValue]=useState(0);
 return <div className="return-quantity"><div><strong>{label}</strong><p>الكمية المشتراة: {max}</p></div><div className="flex items-center gap-1" dir="ltr"><Button type="button" variant="outline" aria-label={'تقليل كمية '+label} disabled={value===0} onClick={()=>setValue(n=>Math.max(0,n-1))}>−</Button><Input aria-label={'كمية إرجاع '+label} name={'variant:'+id} type="number" className="!w-16 text-center" min={0} max={max} value={value} onChange={e=>{const n=Number(e.target.value);setValue(Number.isFinite(n)?Math.max(0,Math.min(max,Math.trunc(n))):0)}} required/><Button type="button" variant="outline" aria-label={'زيادة كمية '+label} disabled={value===max} onClick={()=>setValue(n=>Math.min(max,n+1))}>+</Button></div></div>;
}
