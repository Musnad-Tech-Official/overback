'use client';
import {useId,useState} from 'react';
import {Button} from './button';
import {Input} from './input';
export function GeneratedCodeField({name,label,initial,kind,maxLength}:{name:string;label:string;initial:string;kind:'sku'|'region';maxLength:number}){
 const id=useId(),[value,setValue]=useState(initial),[failed,setFailed]=useState(false);
 function generate(){try{const hex=Array.from(crypto.getRandomValues(new Uint8Array(6)),b=>b.toString(16).padStart(2,'0')).join('');setValue(kind==='sku'?'SKU-'+hex.toUpperCase():'region-'+hex);setFailed(false)}catch{setFailed(true)}}
 return <div className="grid gap-1"><label htmlFor={id}>{label}</label><div className="flex min-w-0 items-center gap-2"><Input id={id} name={name} dir="ltr" required maxLength={maxLength} value={value} onChange={e=>setValue(e.target.value)}/><Button type="button" variant="outline" onClick={generate}>توليد رمز</Button></div><p className="text-xs text-[var(--muted)]">رمز مقترح تلقائياً، ويمكنك تعديله إذا كان لديك رمز معتمد.</p>{failed&&<p role="alert">تعذر توليد الرمز. يمكنك إدخاله يدوياً.</p>}</div>;
}
