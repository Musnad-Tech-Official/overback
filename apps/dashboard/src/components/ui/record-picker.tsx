'use client';
import {useId,useState} from 'react';
import {Input} from './input';
import {RadioGroup,RadioGroupItem} from './radio-group';
import {Label} from './label';
type Option={value:string;label:string};
export function RecordPicker({name,label,options,initial=''}:{name:string;label:string;options:Option[];initial?:string}){
 const id=useId(),[value,setValue]=useState(options.some(o=>o.value===initial)?initial:''),[query,setQuery]=useState('');
 const normalized=query.trim().toLocaleLowerCase();
 const visible=options.filter(o=>o.value===value||o.label.toLocaleLowerCase().includes(normalized));
 return <fieldset className="record-picker min-w-0"><legend id={id+'-legend'}>{label}</legend>{options.length>5&&<Input aria-label={'البحث: '+label} placeholder="ابحث…" value={query} onChange={e=>setQuery(e.target.value)}/>}<RadioGroup dir="rtl" required name={name} aria-labelledby={id+'-legend'} value={value} onValueChange={setValue} className="record-picker-list">{options.map(o=><div hidden={!visible.includes(o)} key={o.value} className="record-picker-option" data-selected={value===o.value}><RadioGroupItem id={id+o.value} value={o.value}/><Label htmlFor={id+o.value}>{o.label}</Label></div>)}{!visible.length&&<p role="status">لا توجد نتائج مطابقة. امسح البحث لعرض الخيارات.</p>}</RadioGroup></fieldset>;
}
