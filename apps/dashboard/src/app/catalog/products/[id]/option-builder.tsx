'use client';
import {useState} from 'react';
import {variantAttributeFields,variantAttributeLabels} from '@overback/validation';
import {blankAxes,buildOptions,optionName,optionKey} from '../../../../lib/product-option-builder';
import {Button} from '../../../../components/ui/button';
import {Input} from '../../../../components/ui/input';
import {SubmitButton} from '../../../../components/ui/submit-button';
import {Table} from '../../../../components/ui/table';
import {generateProductOptions} from './option-actions';
import {CustomOptionFields} from './custom-option-builder';
export function OptionFields({empty,existing,initial=false,regions,customEnabled=false}:{empty:boolean;existing:string[];initial?:boolean;customEnabled?:boolean;regions?:{id:string;name:string}[]}){
 const [mode,setMode]=useState<'simple'|'multiple'|'later'|'custom'>(initial?'later':empty?'simple':'multiple'),[axes,setAxes]=useState(blankAxes),[excluded,setExcluded]=useState<string[]>([]);
 const result=buildOptions(axes),keys=new Set(existing),rows=result.rows.filter(row=>!keys.has(optionKey(row))),selected=rows.filter(row=>!excluded.includes(optionKey(row)));
 return <div className="grid gap-3">
  <input type="hidden" name="mode" value={mode}/>
  {empty&&<div className="grid gap-2 sm:grid-cols-2">{(initial?(customEnabled?(['later','simple','multiple','custom'] as const):(['later','simple','multiple'] as const)):(['simple','multiple'] as const)).map(m=><Button key={m} type="button" variant={mode===m?'default':'outline'} aria-pressed={mode===m} onClick={()=>setMode(m)}>{m==='later'?'تحديد الخيارات لاحقاً':m==='simple'?'منتج بسيط':m==='custom'?'خصائص مخصصة':'منتج متعدد الخيارات'}</Button>)}</div>}
  {mode==='custom'?<CustomOptionFields initial/>:mode==='later'?<p className="text-sm text-[var(--muted)]">احفظ المسودة ثم جهز الخيارات والأسعار قبل النشر.</p>:mode==='simple'?<p className="text-sm text-[var(--muted)]">ينشئ النظام وحدة بيع واحدة تلقائياً. بعد ذلك حدد السعر وأضف المخزون من إجراءات الاستلام.</p>:<>
  <p className="text-sm text-[var(--muted)]">أدخل القيم اللازمة فقط، مفصولة بفاصلة. اترك الخصائص غير المطلوبة فارغة.</p>
  <div className="grid gap-3 sm:grid-cols-2">{variantAttributeFields.map(field=><label key={field}>{variantAttributeLabels[field]}<Input value={axes[field]} maxLength={1000} placeholder={{color_ar:'أسود، أبيض',size_ar:'S, M, L',capacity_ar:'128 GB, 256 GB',material_ar:'قطن، كتان'}[field]} onChange={e=>{setAxes(old=>({...old,[field]:e.target.value}));setExcluded([])}}/></label>)}</div>
  {result.error&&<p role="alert" className="text-sm text-[var(--danger)]">{result.error}</p>}
  {rows.length>0&&<Table label="الخيارات الناتجة"><thead><tr><th>إضافة</th><th>اسم الخيار</th></tr></thead><tbody>{rows.map(row=>{const key=optionKey(row),checked=!excluded.includes(key);return <tr key={key}><td><input type="checkbox" aria-label={'إضافة '+optionName(row)} checked={checked} onChange={e=>setExcluded(old=>e.target.checked?old.filter(x=>x!==key):[...old,key])}/></td><td>{optionName(row)}{checked&&<input type="hidden" name="option" value={JSON.stringify(row)}/>}</td></tr>})}</tbody></Table>}
  {result.rows.length>rows.length&&<p className="text-sm text-[var(--muted)]">تم استبعاد الخيارات الموجودة مسبقاً ({result.rows.length-rows.length}).</p>}
  <p className="text-sm">سيتم إنشاء {selected.length} خيار. تولّد الرموز تلقائياً. لا يتوفر الخيار للبيع دون سعر ومخزون صالحين.</p>
  </>}
  {initial&&mode!=='later'&&regions!==undefined&&<section className="grid gap-2 border-t border-[var(--border)] pt-3"><h4 className="font-bold">أسعار البيع الأولية</h4><p className="text-sm text-[var(--muted)]">السعر لكل منطقة بالريال اليمني، ويطبق على كل الخيارات المحددة. اترك المنطقة فارغة لتسعيرها لاحقاً. يمكنك تخصيص سعر كل خيار بعد الحفظ.</p>{regions.length?regions.map(r=><label key={r.id}>{r.name}<input type="hidden" name="initial_price_region" value={r.id}/><Input name={'initial_price_'+r.id} inputMode="numeric" dir="ltr" maxLength={12} pattern="[1-9][0-9]{0,11}" placeholder="السعر (ر.ي)"/></label>):<p>لا توجد مناطق تسعير نشطة. يمكنك تجهيز الأسعار لاحقاً.</p>}<p className="text-xs text-[var(--muted)]">الحد الأقصى 200 سعر في العملية الواحدة.</p></section>}
  {initial?<>{mode==='multiple'&&(!selected.length||!!result.error)&&<p role="alert" className="text-sm text-[var(--danger)]">حدد خياراً صالحاً أو اختر التجهيز لاحقاً قبل الحفظ.</p>}</>:<div><SubmitButton disabled={mode==='multiple'&&(!selected.length||!!result.error)}>{mode==='simple'?'تجهيز المنتج البسيط':'إنشاء الخيارات المحددة'}</SubmitButton></div>}
 </div>;
}

export function OptionBuilder({product,empty,existing}:{product:string;empty:boolean;existing:string[]}){return <form action={generateProductOptions} className="grid gap-3"><input type="hidden" name="product" value={product}/><OptionFields empty={empty} existing={existing}/></form>}
