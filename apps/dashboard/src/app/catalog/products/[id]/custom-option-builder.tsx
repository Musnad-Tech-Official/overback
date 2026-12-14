'use client';
import {Plus,Trash2} from 'lucide-react';
import {Badge} from '../../../../components/ui/badge';
import {Checkbox} from '../../../../components/ui/checkbox';
import {useState} from 'react';
import {Button} from '../../../../components/ui/button';
import {Input} from '../../../../components/ui/input';
import {Table} from '../../../../components/ui/table';
import {SubmitButton} from '../../../../components/ui/submit-button';
import {buildCustomOptions,customKey,customName,type CustomAxis} from '../../../../lib/custom-option-builder';
import {generateCustomProductOptions} from './option-actions';
import {InitialPriceFields} from './initial-price-fields';
export function CustomOptionFields({initial=false,fixedNames=[],regions}:{initial?:boolean;fixedNames?:string[];regions?:{id:string;name:string}[]}){
 const [axes,setAxes]=useState<CustomAxis[]>(()=>fixedNames.length?fixedNames.map(name=>({name,values:''})):[{name:'',values:''}]),[excluded,setExcluded]=useState<string[]>([]);
 const result=buildCustomOptions(axes),selected=result.rows.filter(r=>!excluded.includes(customKey(r)));
 const update=(i:number,patch:Partial<CustomAxis>)=>{setAxes(old=>old.map((a,j)=>j===i?{...a,...patch}:a));setExcluded([])};
 return <div className="grid gap-3">
 <div data-option-stage className="grid gap-3"><p className="text-sm text-[var(--muted)]">أضف خصائص تناسب المنتج، مثل النكهة أو الوزن أو نوع التغليف. يمكنك إضافة حتى أربع خصائص، وتوليد 50 خياراً.</p>
 {axes.map((axis,i)=><div key={i} className="grid gap-2 rounded-lg border border-[var(--border)] p-3 sm:grid-cols-2"><label>اسم الخاصية {i+1}<Input value={axis.name} readOnly={fixedNames.length>0} maxLength={40} placeholder="مثال: النكهة" onChange={e=>update(i,{name:e.target.value})}/></label><label>قيم الخاصية {i+1}<Input value={axis.values} maxLength={1000} placeholder="فراولة، شوكولاتة" onChange={e=>update(i,{values:e.target.value})}/><span className="flex flex-wrap gap-1">{[...new Set(axis.values.split(/[,،\n]/).map(v=>v.trim()).filter(Boolean))].map(v=><Badge key={v} variant="secondary">{v}</Badge>)}</span></label>{!fixedNames.length&&axes.length>1&&<Button type="button" variant="ghost" onClick={()=>{setAxes(old=>old.filter((_,j)=>i!==j));setExcluded([])}}><Trash2 size={14}/>إزالة الخاصية {i+1}</Button>}</div>)}
 {!fixedNames.length&&<div><Button type="button" variant="outline" disabled={axes.length>=4} onClick={()=>setAxes(old=>[...old,{name:'',values:''}])}><Plus size={14}/>إضافة خاصية أخرى</Button></div>}
 {result.error&&<p role="alert" className="text-sm text-[var(--danger)]">{result.error}</p>}
 {result.rows.length>0&&<Table label="الخيارات المخصصة الناتجة"><thead><tr><th>إضافة</th><th>الخيار</th></tr></thead><tbody>{result.rows.map(row=>{const k=customKey(row),checked=!excluded.includes(k);return <tr key={k}><td><Checkbox aria-label={'إضافة '+customName(row)} checked={checked} onCheckedChange={nextChecked=>setExcluded(old=>(nextChecked===true)?old.filter(x=>x!==k):[...old,k])}/></td><td>{customName(row)}{checked&&<input type="hidden" name="custom_option" value={JSON.stringify(row)}/>}</td></tr>})}</tbody></Table>}
 </div>{initial&&regions!==undefined&&<InitialPriceFields options={selected.map(row=>({key:customKey(row),name:customName(row)}))} regions={regions}/>}
 <p data-option-stage>عدد الخيارات المحددة: {selected.length}</p>{initial?(!selected.length||!!result.error)&&<p data-option-stage role="alert">حدد خيارات صالحة قبل حفظ المنتج.</p>:<div><SubmitButton disabled={!selected.length||!!result.error}>إنشاء الخيارات المخصصة</SubmitButton></div>}
 </div>;
}

export function CustomOptionBuilder({product,fixedNames=[]}:{product:string;fixedNames?:string[]}){return <form action={generateCustomProductOptions} className="grid gap-3"><input type="hidden" name="product" value={product}/><CustomOptionFields fixedNames={fixedNames}/></form>}
