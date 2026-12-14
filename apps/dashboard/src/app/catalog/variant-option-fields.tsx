'use client';
import {useState} from 'react';
import {variantAttributeFields,variantAttributeLabels} from '@overback/validation';
import {Plus,X} from 'lucide-react';
import {Input} from '../../components/ui/input';
import {Button} from '../../components/ui/button';
type Field=typeof variantAttributeFields[number];
type Values=Record<Field,string>;
export function VariantOptionFields({initialName,initialValues,editing}:{initialName:string;initialValues:Values;editing:boolean}){
 const [values,setValues]=useState(initialValues),[custom,setCustom]=useState(editing),[name,setName]=useState(initialName);
 const [visible,setVisible]=useState<Field[]>(()=>variantAttributeFields.filter(k=>!!initialValues[k]));
 const generated=variantAttributeFields.map(k=>values[k].trim()).filter(Boolean).join(' / ')||'قياسي';
 return <section className="sm:col-span-2 grid gap-3 rounded-xl border border-[var(--border)] p-3">
  <div><h3 className="font-bold">خيارات المنتج</h3><p className="text-sm text-[var(--muted)]">أضف فقط الخصائص التي تميز هذا الخيار. إذا لم توجد خصائص فسيُسمى قياسي.</p></div>
  <div className="grid gap-3 sm:grid-cols-2">{variantAttributeFields.filter(k=>visible.includes(k)).map(k=><label key={k}>{variantAttributeLabels[k]} (اختياري)<Input name={k} maxLength={80} value={values[k]} placeholder={{color_ar:'مثلاً: أسود',size_ar:'مثلاً: L',capacity_ar:'مثلاً: 128 GB',material_ar:'مثلاً: قطن'}[k]} onChange={e=>setValues(v=>({...v,[k]:e.target.value}))}/><Button type="button" size="sm" variant="ghost" onClick={()=>{setValues(v=>({...v,[k]:''}));setVisible(v=>v.filter(x=>x!==k))}}><X size={14}/>إزالة</Button></label>)}</div><div className="flex flex-wrap gap-2">{variantAttributeFields.filter(k=>!visible.includes(k)).map(k=><Button key={k} type="button" size="sm" variant="outline" onClick={()=>setVisible(v=>[...v,k])}><Plus size={14}/>{variantAttributeLabels[k]}</Button>)}</div>{variantAttributeFields.filter(k=>!visible.includes(k)).map(k=><input key={k} type="hidden" name={k} value=""/>)}
  <label>اسم الخيار الظاهر للعميل<Input name="name_ar" maxLength={120} required value={custom?name:generated.slice(0,120)} onChange={e=>{setCustom(true);setName(e.target.value)}}/></label>
  {custom&&<Button type="button" variant="outline" onClick={()=>setCustom(false)}>إنشاء الاسم من الخصائص تلقائياً</Button>}
  <p className="text-xs text-[var(--muted)]">مثال: أسود / L. لا تكرر نفس مجموعة الخصائص لمنتج واحد.</p>
 </section>;
}
