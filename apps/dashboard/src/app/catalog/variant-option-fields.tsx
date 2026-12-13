'use client';
import {useState} from 'react';
import {variantAttributeFields,variantAttributeLabels} from '@overback/validation';
import {Input} from '../../components/ui/input';
import {Button} from '../../components/ui/button';
type Field=typeof variantAttributeFields[number];
type Values=Record<Field,string>;
export function VariantOptionFields({initialName,initialValues,editing}:{initialName:string;initialValues:Values;editing:boolean}){
 const [values,setValues]=useState(initialValues),[custom,setCustom]=useState(editing),[name,setName]=useState(initialName);
 const generated=variantAttributeFields.map(k=>values[k].trim()).filter(Boolean).join(' / ')||'قياسي';
 return <section className="sm:col-span-2 grid gap-3 rounded-xl border border-[var(--border)] p-3">
  <div><h3 className="font-bold">خيارات المنتج</h3><p className="text-sm text-[var(--muted)]">هذا سجل لنوع واحد يمكن شراؤه بسعر ومخزون مستقلين. أدخل الخصائص اللازمة فقط، مثل اللون والمقاس. للمنتج الذي ليس له خيارات اتركها فارغة.</p></div>
  <div className="grid gap-3 sm:grid-cols-2">{variantAttributeFields.map(k=><label key={k}>{variantAttributeLabels[k]} (اختياري)<Input name={k} maxLength={80} value={values[k]} placeholder={{color_ar:'مثلاً: أسود',size_ar:'مثلاً: L',capacity_ar:'مثلاً: 128 GB',material_ar:'مثلاً: قطن'}[k]} onChange={e=>setValues(v=>({...v,[k]:e.target.value}))}/></label>)}</div>
  <label>اسم الخيار الظاهر للعميل<Input name="name_ar" maxLength={120} required value={custom?name:generated.slice(0,120)} onChange={e=>{setCustom(true);setName(e.target.value)}}/></label>
  {custom&&<Button type="button" variant="outline" onClick={()=>setCustom(false)}>إنشاء الاسم من الخصائص تلقائياً</Button>}
  <p className="text-xs text-[var(--muted)]">مثال: أسود / L. لا تكرر نفس مجموعة الخصائص لمنتج واحد.</p>
 </section>;
}
