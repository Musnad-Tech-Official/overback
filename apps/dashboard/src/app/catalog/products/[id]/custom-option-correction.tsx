'use client';
import {Disclosure,DisclosureTrigger,DisclosureContent} from '../../../../components/ui/disclosure';
import {Checkbox} from '../../../../components/ui/checkbox';
import {useState} from 'react';
import {Input} from '../../../../components/ui/input';
import {SubmitButton} from '../../../../components/ui/submit-button';
import {parseCustomOptions,customName,type CustomValue} from '../../../../lib/custom-option-builder';
import {correctCustomOption} from './option-actions';
export function CustomOptionCorrection({product,variant,page,pairs}:{product:string;variant:string;page:number;pairs:CustomValue[]}){
 const [values,setValues]=useState(()=>pairs.map(p=>p.value)),[confirmed,setConfirmed]=useState(false);
 const proposed=parseCustomOptions([pairs.map((p,i)=>({name:p.name,value:values[i]}))]);
 const changed=!!proposed&&JSON.stringify(proposed[0])!==JSON.stringify(pairs);
 return <Disclosure className="rounded-lg border border-[var(--border)] p-3">
 <DisclosureTrigger className="font-bold cursor-pointer">تصحيح قيم الخيار المخصص</DisclosureTrigger><DisclosureContent>
 <form action={correctCustomOption} className="grid gap-2 pt-3">
 <input type="hidden" name="product" value={product}/><input type="hidden" name="variant" value={variant}/><input type="hidden" name="page" value={page}/><input type="hidden" name="expected" value={JSON.stringify(pairs)}/>
 <p className="text-sm text-[var(--muted)]">للمسودات التي لم تُنشر ولم ترتبط بسعر أو مخزون أو طلب أو عرض. أسماء الخصائص ومعرّف الخيار والرمز لا تتغير.</p>
 {pairs.map((p,i)=><label key={p.name}>قيمة {p.name}<Input name="value" value={values[i]??''} required maxLength={80} onChange={e=>{setValues(old=>old.map((v,j)=>i===j?e.target.value:v));setConfirmed(false)}}/></label>)}
 {proposed?<p className="text-sm">الاسم بعد التصحيح: {customName(proposed[0]!)}</p>:<p role="alert">أدخل قيماً صالحة واسم خيار لا يتجاوز 120 حرفاً.</p>}
 <label className="operation-check"><Checkbox name="confirmed" value="yes" required checked={confirmed} onCheckedChange={nextChecked=>setConfirmed((nextChecked===true))}/> راجعت القيم الجديدة.</label>
 <div><SubmitButton disabled={!changed||!confirmed}>حفظ تصحيح الخيار</SubmitButton></div>
 </form></DisclosureContent></Disclosure>;
}
