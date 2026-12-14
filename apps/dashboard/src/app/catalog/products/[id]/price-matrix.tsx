'use client';
import {Checkbox} from '../../../../components/ui/checkbox';
import {useState} from 'react';
import {Button} from '../../../../components/ui/button';
import {Input} from '../../../../components/ui/input';
import {Table} from '../../../../components/ui/table';
import {SubmitButton} from '../../../../components/ui/submit-button';
import {saveProductPrices} from './price-actions';
type Cell={variant_id:string;region_id:string;price_yer:string;active:boolean};
export function PriceMatrix({product,page,variants,regions,prices}:{product:string;page:number;variants:{id:string;name:string}[];regions:{id:string;name:string}[];prices:Cell[]}){
 const cells=variants.flatMap(v=>regions.map(r=>{const old=prices.find(p=>p.variant_id===v.id&&p.region_id===r.id);return {key:v.id+':'+r.id,old}}));
 const [values,setValues]=useState<Record<string,string>>(()=>Object.fromEntries(cells.map(c=>[c.key,c.old?.price_yer??'']))),[base,setBase]=useState(''),[scope,setScope]=useState<string>(''),[confirmed,setConfirmed]=useState(false);
 const changed=cells.filter(c=>(values[c.key]??'')!==(c.old?.price_yer??'')).length;
 const valid=/^[1-9][0-9]{0,11}$/.test(base);
 const applyRegion=()=>{if(!scope||!valid)return;setValues(old=>({...old,...Object.fromEntries(cells.filter(c=>c.key.endsWith(':'+scope)).map(c=>[c.key,base]))}));setConfirmed(false)};
 return <form action={saveProductPrices} className="grid gap-3">
 <input type="hidden" name="product" value={product}/><input type="hidden" name="page" value={page}/>
 <div className="rounded-lg border border-[var(--border)] p-3 grid gap-2"><p className="text-sm font-medium">تعديل موحد لخيارات منطقة واحدة</p><div className="flex flex-wrap gap-1">{regions.map(r=><Button key={r.id} type="button" size="sm" variant={scope===r.id?'secondary':'outline'} aria-pressed={scope===r.id} onClick={()=>setScope(r.id)}>{r.name}</Button>)}</div><div className="flex flex-wrap items-end gap-2"><label className="flex-1 min-w-32">السعر (ر.ي)<Input value={base} onChange={e=>setBase(e.target.value)} inputMode="numeric" dir="ltr" maxLength={12}/></label><Button type="button" size="sm" variant="outline" disabled={!valid||!scope} onClick={applyRegion}>تطبيق على المنطقة</Button></div></div>
 <Table label="مصفوفة أسعار المنتج"><thead><tr><th>الخيار</th>{regions.map(r=><th key={r.id}>{r.name} (ر.ي)</th>)}</tr></thead><tbody>{variants.map(v=><tr key={v.id}><td className="font-medium">{v.name}</td>{regions.map(r=>{const key=v.id+':'+r.id,old=prices.find(p=>p.variant_id===v.id&&p.region_id===r.id);return <td key={key} className="min-w-28"><input type="hidden" name="cell" value={key}/><input type="hidden" name={'expected_'+key} value={old?.price_yer??''}/><input type="hidden" name={'active_'+key} value={old?String(old.active):''}/><Input name={'price_'+key} aria-label={'سعر '+v.name+' في '+r.name} dir="ltr" inputMode="numeric" pattern="[1-9][0-9]{0,11}" required={!!old} maxLength={12} value={values[key]??''} onChange={e=>{setValues(prev=>({...prev,[key]:e.target.value}));setConfirmed(false)}} placeholder="غير مسعّر"/>{old&&!old.active&&<span className="text-xs text-[var(--muted)]">السعر معطّل</span>}</td>})}</tr>)}</tbody></Table>
 <p className="text-sm text-[var(--muted)]">الخانة الفارغة تعني عدم تحديد سعر جديد. الأسعار الجديدة نشطة، ولا تتغير حالة الأسعار الموجودة. تغيير منطقة لا يغير المناطق الأخرى.</p>
 <label className="operation-check"><Checkbox required name="confirmed" value="yes" checked={confirmed} onCheckedChange={v=>setConfirmed(v===true)}/> راجعت الأسعار ({changed} تغييرات)</label>
 <div className="flex flex-wrap gap-2"><Button variant="outline" type="button" onClick={()=>{setValues(Object.fromEntries(cells.map(c=>[c.key,c.old?.price_yer??''])));setConfirmed(false)}}>تراجع عن التعديلات</Button><SubmitButton disabled={!changed||!confirmed}>حفظ الأسعار</SubmitButton></div>
 </form>;
}
