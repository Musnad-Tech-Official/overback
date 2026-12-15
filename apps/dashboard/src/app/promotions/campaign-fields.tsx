'use client';
import {useState} from 'react';
import {Input} from '../../components/ui/input';
import {Button} from '../../components/ui/button';
import {Select} from '../../components/ui/select';
export function CouponFields({initial}:{initial:string}){
 const [code,setCode]=useState(initial),[failed,setFailed]=useState(false);
 function regenerate(){try{const bytes=crypto.getRandomValues(new Uint8Array(6));setCode('OB-'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('').toUpperCase());setFailed(false)}catch{setFailed(true)}}
 return <div className="grid gap-1"><label htmlFor="coupon-code">رمز الكوبون (مطلوب للاعتماد الفعلي)</label><div className="flex items-center gap-2"><Input id="coupon-code" name="code" dir="ltr" maxLength={32} value={code} onChange={e=>setCode(e.target.value.toUpperCase())}/><Button type="button" variant="outline" onClick={regenerate}>توليد رمز</Button></div><p className="text-xs text-[var(--muted)]">الرمز مقترح تلقائياً؛ يمكنك تغييره أو تركه فارغاً لحملة مسودة غير قابلة للاعتماد.</p>{failed&&<p role="alert">تعذر توليد الرمز. يمكنك إدخاله يدوياً.</p>}</div>;
}
export function DiscountFields({initialKind,initialAmount}:{initialKind:string;initialAmount:number}){
 const [kind,setKind]=useState(initialKind),[amount,setAmount]=useState(String(initialAmount));
 function change(next:string){setKind(next);setAmount(next==='percentage'?'10':next==='fixed_yer'?'':'0')}
 return <><label>نوع الخصم<Select name="kind" value={kind} onChange={e=>change(e.target.value)}><option value="percentage">خصم نسبة مئوية</option><option value="fixed_yer">خصم ثابت بالريال اليمني</option><option value="free_delivery">توصيل مجاني</option></Select></label>{kind==='free_delivery'?<div className="grid gap-1"><input type="hidden" name="amount" value="0"/><p className="text-sm">خصم رسوم التوصيل بالكامل؛ لا يلزم إدخال قيمة.</p></div>:<label>{kind==='percentage'?'نسبة الخصم (%)':'قيمة الخصم بالريال اليمني'}<Input name="amount" type="number" min={1} max={kind==='percentage'?100:999999999999} step={1} required value={amount} onChange={e=>setAmount(e.target.value)}/></label>}</>;
}
