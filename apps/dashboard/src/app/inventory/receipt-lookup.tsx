'use client';
import {useEffect,useRef,useState,useId} from 'react';
import {Button} from '../../components/ui/button';
import {Input} from '../../components/ui/input';
import {Select} from '../../components/ui/select';
import {Badge} from '../../components/ui/badge';
import {Search as SearchIcon,Check,ChevronLeft,ChevronRight} from 'lucide-react';
type Option={id:string;name:string};
type Field='product'|'name'|'sku'|'barcode';
type Search={field:Field;term:string;page:number};
export function ReceiptLookup({kind,name,label,initial=null,history=false,required=true,onSelectionChange}:{kind:'supplier'|'variant';name:string;label:string;initial?:Option|null;history?:boolean;required?:boolean;onSelectionChange?:(id:string)=>void}){
 const id=useId(),[field,setField]=useState<Field>(kind==='supplier'?'name':'product'),[term,setTerm]=useState(''),[selected,setSelected]=useState<Option|null>(initial),[rows,setRows]=useState<Option[]>([]),[query,setQuery]=useState<Search|null>(null),[more,setMore]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>()=>pending.current?.abort(),[]);
 async function search(next:Search){
  pending.current?.abort();const controller=new AbortController();pending.current=controller;
  setBusy(true);setError(false);setRows([]);setMore(false);setQuery(next);
  try{
   const params=new URLSearchParams({kind,field:next.field,q:next.term,page:String(next.page)});if(history&&kind==='supplier')params.set('scope','history');
   const response=await fetch('/inventory/receipt-lookup?'+params,{signal:controller.signal,cache:'no-store'});
   if(!response.ok)throw Error('lookup');
   const result=await response.json();
   if(!Array.isArray(result.rows)||result.rows.length>30||typeof result.more!=='boolean'||!result.rows.every((r:unknown)=>r&&typeof r==='object'&&'id' in r&&typeof r.id==='string'&&'name' in r&&typeof r.name==='string'))throw Error('lookup response');
   if(!controller.signal.aborted){setRows(result.rows);setMore(result.more);}
  }catch{if(!controller.signal.aborted)setError(true)}
  finally{if(pending.current===controller&&!controller.signal.aborted)setBusy(false)}
 }
 const resetResults=()=>{pending.current?.abort();pending.current=null;setRows([]);setQuery(null);setMore(false);setBusy(false);setError(false)};
 const choose=(option:Option|null)=>{setSelected(option);onSelectionChange?.(option?.id??'')};
 const options=selected&&!rows.some(r=>r.id===selected.id)?[selected,...rows]:rows;
 const exact=field==='sku'||field==='barcode';
 const invalid=exact&&!/^[A-Za-z0-9_-]{1,64}$/.test(term.trim());
 return <div className="grid min-w-0 gap-2"><label htmlFor={id}>{label}</label>
 <div className="grid gap-2">
 {kind==='variant'&&<label>طريقة البحث<Select aria-label={'طريقة البحث عن '+label} value={field} onChange={e=>{resetResults();setField(e.target.value as Field)}}><option value="product">اسم المنتج</option><option value="name">اسم المتغير</option><option value="sku">رمز SKU (مطابق)</option><option value="barcode">باركود (مطابق)</option></Select></label>}
 <Input aria-label={'بحث '+label} value={term} onChange={e=>{resetResults();setTerm(e.target.value)}} maxLength={120} placeholder={exact?'أدخل الرمز كاملاً':'الاسم أو اتركه فارغاً للتصفح'} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(!invalid&&!busy)void search({field,term:term.trim(),page:0})}}}/>
 <Button type="button" variant="outline" disabled={busy||invalid} onClick={()=>void search({field,term:term.trim(),page:0})}><SearchIcon aria-hidden="true"/> {busy?'جارٍ البحث…':'بحث عن '+label}</Button>
 </div>
 <Select id={id} name={name} value={selected?.id??''} required={required} onChange={e=>{const option=options.find(r=>r.id===e.target.value)??null;choose(option)}}><option value="">اختر {label}</option>{options.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</Select>
 {selected&&<Badge variant="secondary" className="max-w-full whitespace-normal break-words"><Check aria-hidden="true"/>{selected.name}</Badge>}
 {rows.length>0&&<div className="grid max-h-48 gap-1 overflow-y-auto rounded-md border p-1" aria-label={'نتائج بحث '+label}>{rows.map(option=><Button key={option.id} type="button" variant={selected?.id===option.id?'secondary':'ghost'} aria-pressed={selected?.id===option.id} className="h-auto min-h-11 justify-start whitespace-normal text-start" onClick={()=>choose(option)}>{selected?.id===option.id&&<Check aria-hidden="true"/>}<span className="min-w-0 break-words">{option.name}</span></Button>)}</div>}
 <div aria-live="polite" className="text-sm text-[var(--muted)]">{error?'تعذر البحث. أعد المحاولة.':busy?'جارٍ تحميل النتائج…':query?rows.length?'عدد نتائج الصفحة: '+rows.length:'لا توجد نتائج.':selected?'تم تحديد السجل. يمكنك تغييره بالبحث.':'ابحث أولاً لاختيار سجل.'}</div>
 {query&&!error&&<div className="flex flex-wrap gap-2"><Button type="button" variant="ghost" disabled={busy||query.page===0} onClick={()=>void search({...query,page:query.page-1})}><ChevronRight aria-hidden="true"/>السابق</Button><Button type="button" variant="ghost" disabled={busy||!more||query.page>=10000} onClick={()=>void search({...query,page:query.page+1})}>التالي<ChevronLeft aria-hidden="true"/></Button></div>}
 </div>;
}
