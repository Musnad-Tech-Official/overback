'use client';
import {Package,Layers,Clock,Check,Plus,X} from 'lucide-react';
import {Badge} from '../../../../components/ui/badge';
import {Checkbox} from '../../../../components/ui/checkbox';
import {useState} from 'react';
import {variantAttributeFields,variantAttributeLabels} from '@overback/validation';
import {blankAxes,buildOptions,optionName,optionKey} from '../../../../lib/product-option-builder';
import {Button} from '../../../../components/ui/button';
import {Input} from '../../../../components/ui/input';
import {SubmitButton} from '../../../../components/ui/submit-button';
import {Table} from '../../../../components/ui/table';
import {generateProductOptions} from './option-actions';
import {CustomOptionFields} from './custom-option-builder';
import {InitialPriceFields} from './initial-price-fields';
export function OptionFields({empty,existing,initial=false,regions,customEnabled=false}:{empty:boolean;existing:string[];initial?:boolean;customEnabled?:boolean;regions?:{id:string;name:string}[]}){
 const [mode,setMode]=useState<'simple'|'multiple'|'later'|'custom'>(empty?'simple':'multiple'),[axes,setAxes]=useState(blankAxes),[excluded,setExcluded]=useState<string[]>([]),[visible,setVisible]=useState<(typeof variantAttributeFields[number])[]>([]);
 const result=buildOptions(axes),keys=new Set(existing),rows=result.rows.filter(row=>!keys.has(optionKey(row))),selected=rows.filter(row=>!excluded.includes(optionKey(row)));
 return <div className="grid gap-3">
  <input type="hidden" name="mode" value={mode}/>
  {empty&&<div data-option-stage className="grid gap-2"><div className="grid gap-2 sm:grid-cols-2">{(['simple',initial&&customEnabled?'custom':'multiple'] as const).map(m=><Button key={m} type="button" variant={mode===m?'secondary':'outline'} className="ob-option-mode" aria-pressed={mode===m} onClick={()=>setMode(m)}>{m==='simple'?<Package/>:<Layers/>}<span className="grid gap-1 text-start"><strong>{m==='simple'?'منتج بسيط':'منتج متعدد الخيارات'}</strong><small className="font-normal text-muted-foreground">{m==='simple'?'وحدة بيع واحدة بسعر ومخزون مستقلين':'ألوان أو مقاسات أو خصائص مختلفة'}</small></span>{mode===m&&<Check className="ms-auto"/>}</Button>)}</div>{initial&&<div className="flex flex-wrap gap-1">{customEnabled&&<Button type="button" variant={mode==='multiple'?'secondary':'ghost'} size="sm" aria-pressed={mode==='multiple'} onClick={()=>setMode('multiple')}>خيارات قياسية</Button>}<Button type="button" variant={mode==='later'?'secondary':'ghost'} size="sm" aria-pressed={mode==='later'} onClick={()=>setMode('later')}><Clock size={14}/>تحديد الخيارات لاحقاً</Button></div>}</div>}
  {mode==='custom'?<CustomOptionFields initial regions={regions}/>:mode==='later'?<p data-option-stage className="text-sm text-[var(--muted)]">احفظ المسودة ثم جهز الخيارات والأسعار قبل النشر.</p>:mode==='simple'?<p data-option-stage className="text-sm text-[var(--muted)]">ينشئ النظام وحدة بيع واحدة تلقائياً. بعد ذلك حدد السعر وأضف المخزون من إجراءات الاستلام.</p>:<div data-option-stage className="grid gap-3">
  <p className="text-sm text-[var(--muted)]">أدخل القيم اللازمة فقط، مفصولة بفاصلة. اترك الخصائص غير المطلوبة فارغة.</p>
  <div className="grid gap-2 sm:grid-cols-2">{variantAttributeFields.filter(f=>visible.includes(f)).map(field=><div key={field} className="rounded-lg border border-[var(--border)] p-3 grid gap-2"><div className="flex items-center justify-between"><label htmlFor={'axis-'+field}>{variantAttributeLabels[field]}</label><Button type="button" variant="ghost" size="icon-sm" aria-label={'إزالة '+variantAttributeLabels[field]} onClick={()=>{setVisible(v=>v.filter(f=>f!==field));setAxes(old=>({...old,[field]:''}));setExcluded([])}}><X size={14}/></Button></div><Input id={'axis-'+field} value={axes[field]} maxLength={1000} placeholder={{color_ar:'أسود، أبيض',size_ar:'S, M, L',capacity_ar:'128 GB, 256 GB',material_ar:'قطن، كتان'}[field]} onChange={e=>{setAxes(old=>({...old,[field]:e.target.value}));setExcluded([])}}/><div className="flex flex-wrap gap-1">{[...new Set(axes[field].split(/[,،\n]/).map(v=>v.trim()).filter(Boolean))].map(v=><Badge key={v} variant="secondary">{v}</Badge>)}</div></div>)}</div><div className="flex flex-wrap gap-1">{variantAttributeFields.filter(f=>!visible.includes(f)).map(field=><Button key={field} type="button" size="sm" variant="outline" onClick={()=>setVisible(v=>[...v,field])}><Plus size={14}/>{variantAttributeLabels[field]}</Button>)}</div>
  {result.error&&<p role="alert" className="text-sm text-[var(--danger)]">{result.error}</p>}
  {rows.length>0&&<Table label="الخيارات الناتجة"><thead><tr><th>إضافة</th><th>اسم الخيار</th></tr></thead><tbody>{rows.map(row=>{const key=optionKey(row),checked=!excluded.includes(key);return <tr key={key}><td><Checkbox aria-label={'إضافة '+optionName(row)} checked={checked} onCheckedChange={nextChecked=>setExcluded(old=>(nextChecked===true)?old.filter(x=>x!==key):[...old,key])}/></td><td>{optionName(row)}{checked&&<input type="hidden" name="option" value={JSON.stringify(row)}/>}</td></tr>})}</tbody></Table>}
  {result.rows.length>rows.length&&<p className="text-sm text-[var(--muted)]">تم استبعاد الخيارات الموجودة مسبقاً ({result.rows.length-rows.length}).</p>}
  <p className="text-sm">سيتم إنشاء {selected.length} خيار. تولّد الرموز تلقائياً. لا يتوفر الخيار للبيع دون سعر ومخزون صالحين.</p>
  </div>}
  {initial&&mode!=='later'&&mode!=='custom'&&regions!==undefined&&<InitialPriceFields key={mode} options={mode==='simple'?[{key:'simple',name:'قياسي'}]:selected.map(row=>({key:optionKey(row),name:optionName(row)}))} regions={regions}/>}
  {initial?<>{mode==='multiple'&&(!selected.length||!!result.error)&&<p data-option-stage role="alert" className="text-sm text-[var(--danger)]">حدد خياراً صالحاً أو اختر التجهيز لاحقاً قبل الحفظ.</p>}</>:<div><SubmitButton disabled={mode==='multiple'&&(!selected.length||!!result.error)}>{mode==='simple'?'تجهيز المنتج البسيط':'إنشاء الخيارات المحددة'}</SubmitButton></div>}
 </div>;
}

export function OptionBuilder({product,empty,existing}:{product:string;empty:boolean;existing:string[]}){return <form action={generateProductOptions} className="grid gap-3"><input type="hidden" name="product" value={product}/><OptionFields empty={empty} existing={existing}/></form>}
