'use client';
import {useState,useRef,useEffect} from 'react';
import {Button} from '../../components/ui/button';
import {Input} from '../../components/ui/input';
import {Select} from '../../components/ui/select';
import type {GroupRequirement,GroupOption} from '../../lib/promotion-group';
export function GroupEditor({initial,labels}:{initial:GroupRequirement[];labels:GroupOption[]}){
 const [items,setItems]=useState(initial),[term,setTerm]=useState(''),[field,setField]=useState('product'),[rows,setRows]=useState<GroupOption[]>([]),[names,setNames]=useState(labels),[page,setPage]=useState(0),[more,setMore]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[last,setLast]=useState<{field:string;term:string}|null>(null);
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>()=>pending.current?.abort(),[]);
 async function search(n:number,f:string,t:string){
  pending.current?.abort();const controller=new AbortController();pending.current=controller;setBusy(true);setRows([]);setMore(false);setMessage('');setPage(n);setLast({field:f,term:t});
  try{const p=new URLSearchParams({kind:'variant',field:f,q:t,page:String(n)}),res=await fetch('/promotions/group-lookup?'+p,{signal:controller.signal,cache:'no-store'});
   if(!res.ok)throw Error('lookup');const result=await res.json();
   if(!Array.isArray(result.rows)||result.rows.length>30||typeof result.more!=='boolean'||!result.rows.every((v:unknown)=>v&&typeof v==='object'&&'id' in v&&typeof v.id==='string'&&'name' in v&&typeof v.name==='string'))throw Error('response');
   if(!controller.signal.aborted){setRows(result.rows);setMore(result.more);setMessage(result.rows.length?'':'لا توجد منتجات مطابقة.')}
  }catch{if(!controller.signal.aborted)setMessage('تعذر البحث. أعد المحاولة.')}
  finally{if(pending.current===controller&&!controller.signal.aborted)setBusy(false)}
 }
 const invalid=(field==='sku'||field==='barcode')&&!/^[A-Za-z0-9_-]{1,64}$/.test(term.trim());
 return <fieldset className="sm:col-span-2 grid gap-3 rounded-lg border p-3"><legend>عناصر عرض المجموعة (اختياري)</legend><p className="text-sm">اتركها فارغة لكوبون عادي. أضف متغيرين مختلفين على الأقل وحدد الحد الأدنى لكل منهما. يطبق خصم المنتجات على المتغيرات المحددة فقط.</p>
 <input type="hidden" name="group_requirements" value={JSON.stringify(items)}/>
 <label>طريقة البحث<Select value={field} onChange={e=>setField(e.target.value)}><option value="product">اسم المنتج</option><option value="name">اسم المتغير</option><option value="sku">SKU مطابق</option><option value="barcode">باركود مطابق</option></Select></label>
 <Input aria-label="بحث منتجات المجموعة" value={term} maxLength={120} onChange={e=>setTerm(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(!invalid&&!busy)void search(0,field,term.trim())}}}/>
 <Button type="button" variant="outline" disabled={busy||invalid} onClick={()=>void search(0,field,term.trim())}>{busy?'جارٍ البحث…':'بحث عن منتجات المجموعة'}</Button>
 <div aria-live="polite">{message}</div>{rows.map(r=><div key={r.id} className="flex items-center justify-between gap-2"><span>{r.name}</span><Button type="button" variant="outline" disabled={items.length>=10||items.some(i=>i.variant_id===r.id)} onClick={()=>{setItems(old=>[...old,{variant_id:r.id,quantity:1}]);setNames(old=>old.some(v=>v.id===r.id)?old:[...old,r])}}>إضافة</Button></div>)}
 {last&&<div className="flex gap-2"><Button type="button" variant="ghost" disabled={busy||page===0} onClick={()=>void search(page-1,last.field,last.term)}>السابق</Button><Button type="button" variant="ghost" disabled={busy||!more||page>=10000} onClick={()=>void search(page+1,last.field,last.term)}>التالي</Button></div>}
 {items.map((item,i)=><div key={item.variant_id} className="grid gap-2 rounded-lg border p-2"><strong>{names.find(r=>r.id===item.variant_id)?.name??'متغير محفوظ غير متاح: '+item.variant_id}</strong><label>الحد الأدنى للكمية {i+1}<Input type="number" min={1} max={99} step={1} required value={item.quantity||''} onChange={e=>setItems(old=>old.map(v=>v.variant_id===item.variant_id?{...v,quantity:Number(e.target.value)}:v))}/></label><Button type="button" variant="outline" onClick={()=>setItems(old=>old.filter(v=>v.variant_id!==item.variant_id))}>إزالة العنصر {i+1}</Button></div>)}
 {items.length===1&&<p role="alert">أضف متغيراً آخر أو أزل العنصر لإنشاء كوبون عادي.</p>}</fieldset>;
}
