'use client';

import {useId,useState} from 'react';
import {RefreshCw} from 'lucide-react';
import {InputGroup,InputGroupInput,InputGroupAddon,InputGroupButton} from './input-group';

export function GeneratedCodeField({name,label,initial,kind,maxLength}:{name:string;label:string;initial:string;kind:'sku'|'region';maxLength:number}){
 const id=useId(),[value,setValue]=useState(initial),[failed,setFailed]=useState(false);
 function generate(){try{const hex=Array.from(crypto.getRandomValues(new Uint8Array(6)),b=>b.toString(16).padStart(2,'0')).join('');setValue(kind==='sku'?'SKU-'+hex.toUpperCase():'region-'+hex);setFailed(false)}catch{setFailed(true)}}
 return <div className="grid gap-1"><label htmlFor={id}>{label}</label><InputGroup className="min-h-11"><InputGroupInput id={id} name={name} dir="ltr" required maxLength={maxLength} value={value} onChange={e=>setValue(e.target.value)}/><InputGroupAddon align="inline-end"><InputGroupButton type="button" onClick={generate} size="sm"><RefreshCw aria-hidden="true"/>توليد رمز</InputGroupButton></InputGroupAddon></InputGroup><p className="text-xs text-[var(--muted)]">رمز مقترح تلقائياً، ويمكنك تعديله إذا كان لديك رمز معتمد.</p>{failed&&<p role="alert">تعذر توليد الرمز. يمكنك إدخاله يدوياً.</p>}</div>;
}
