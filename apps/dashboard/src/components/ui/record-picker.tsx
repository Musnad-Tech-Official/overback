'use client';
import {useId,useState} from 'react';
import {Input} from './input';
type Option={value:string;label:string};
export function RecordPicker({name,label,options,initial=''}:{name:string;label:string;options:Option[];initial?:string}){
 const id=useId(),[value,setValue]=useState(options.some(o=>o.value===initial)?initial:''),[query,setQuery]=useState('');
 const normalized=query.trim().toLocaleLowerCase();
 const visible=options.filter(o=>o.value===value||o.label.toLocaleLowerCase().includes(normalized));
 return <fieldset className="record-picker min-w-0"><legend>{label}</legend>{options.length>5&&<Input aria-label={'البحث: '+label} placeholder="ابحث…" value={query} onChange={e=>setQuery(e.target.value)}/>}<div className="record-picker-list">{options.map(o=><label hidden={!visible.includes(o)} key={o.value} htmlFor={id+o.value} className="record-picker-option" data-selected={value===o.value}><input id={id+o.value} type="radio" name={name} value={o.value} checked={value===o.value} required onChange={()=>setValue(o.value)}/><span>{o.label}</span></label>)}{!visible.length&&<p role="status">لا توجد نتائج مطابقة. امسح البحث لعرض الخيارات.</p>}</div></fieldset>;
}
