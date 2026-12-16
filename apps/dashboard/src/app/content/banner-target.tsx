'use client';
import {useState} from 'react';
import {Select} from '../../components/ui/select';
import {Input} from '../../components/ui/input';
const kinds={none:'إعلان بلا رابط',catalog:'كل المنتجات',product:'منتج',category:'تصنيف'} as const;
type Kind=keyof typeof kinds;
type Option={id:string;name_ar:string;active:boolean};
export function BannerTarget({initial,products,categories}:{initial:{kind:Kind;product:string;category:string;cta:string};products:Option[];categories:Option[]}){
 const [kind,setKind]=useState<Kind>(initial.kind);
 const options=kind==='product'?products:categories;
 return <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
 <label>نوع الوجهة<Select name="target_kind" value={kind} onChange={e=>setKind(e.target.value as Kind)}>{Object.entries(kinds).map(([key,label])=><option key={key} value={key}>{label}</option>)}</Select></label>
 {kind!=='none'&&<label>نص الزر<Input name="cta" required defaultValue={initial.cta||"تسوّق الآن"} maxLength={40} placeholder="تسوّق الآن"/></label>}
 {(kind==='product'||kind==='category')&&<label className="sm:col-span-2">{kind==='product'?'المنتج':'التصنيف'}<Select key={kind} name={kind==='product'?'product_id':'category_id'} required defaultValue={kind==='product'?initial.product:initial.category}><option value="">اختر الوجهة</option>{options.map(o=><option key={o.id} value={o.id}>{o.name_ar}{o.active?'':' (غير نشط)'}</option>)}</Select></label>}
 </div>;
}
