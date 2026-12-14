'use client';
import {Checkbox} from '../../../../components/ui/checkbox';
import {useMemo,useState} from 'react';
import {Card,CardHeader,CardTitle,CardDescription} from '../../../../components/ui/card';
import {Badge} from '../../../../components/ui/badge';
import {Select} from '../../../../components/ui/select';
import {RotateCcw,Save} from 'lucide-react';
import {Button} from '../../../../components/ui/button';
import {Input} from '../../../../components/ui/input';
import {Table,TableHeader,TableRow,TableHead,TableBody,TableCell} from '../../../../components/ui/table';
import {SubmitButton} from '../../../../components/ui/submit-button';
import {saveProductPrices} from './price-actions';
type Cell={variant_id:string;region_id:string;price_yer:string;active:boolean};
export function PriceMatrix({product,page,variants,regions,prices}:{product:string;page:number;variants:{id:string;name:string}[];regions:{id:string;name:string}[];prices:Cell[]}){
 const priceByKey=useMemo(()=>new Map(prices.map(p=>[p.variant_id+':'+p.region_id,p])),[prices]);
 const cells=useMemo(()=>variants.flatMap(v=>regions.map(r=>{const key=v.id+':'+r.id;return {key,old:priceByKey.get(key)}})),[variants,regions,priceByKey]);
 const [values,setValues]=useState<Record<string,string>>(()=>Object.fromEntries(cells.map(c=>[c.key,c.old?.price_yer??'']))),[base,setBase]=useState(''),[scope,setScope]=useState<string>(''),[confirmed,setConfirmed]=useState(false);
 const changed=cells.filter(c=>(values[c.key]??'')!==(c.old?.price_yer??'')).length;
 const valid=/^[1-9][0-9]{0,11}$/.test(base);
 const applyRegion=()=>{if(!scope||!valid)return;setValues(old=>({...old,...Object.fromEntries(cells.filter(c=>c.key.endsWith(':'+scope)).map(c=>[c.key,base]))}));setConfirmed(false)};
 return <form action={saveProductPrices} className="grid gap-3">
 <input type="hidden" name="product" value={product}/><input type="hidden" name="page" value={page}/>
 <Card className="grid gap-3"><CardHeader><CardTitle className="text-sm">تعديل موحد لخيارات منطقة واحدة</CardTitle><CardDescription>يطبق السعر على خيارات هذه الصفحة فقط.</CardDescription></CardHeader><label>منطقة التسعير<Select value={scope} onChange={e=>setScope(e.target.value)}><option value="">اختر المنطقة</option>{regions.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</Select></label><div className="flex flex-wrap items-end gap-2"><label className="flex-1 min-w-32">السعر (ر.ي)<Input value={base} onChange={e=>setBase(e.target.value)} inputMode="numeric" dir="ltr" maxLength={12}/></label><Button type="button" size="sm" variant="outline" disabled={!valid||!scope} onClick={applyRegion}>تطبيق على المنطقة</Button></div></Card>
 <Table label="مصفوفة أسعار المنتج" className="ob-price-matrix"><TableHeader><TableRow><TableHead scope="col">الخيار</TableHead>{regions.map(r=><TableHead scope="col" key={r.id}>{r.name} (ر.ي)</TableHead>)}</TableRow></TableHeader><TableBody>{variants.map(v=><TableRow key={v.id}><TableCell className="font-medium ob-price-matrix-title">{v.name}</TableCell>{regions.map(r=>{const key=v.id+':'+r.id,old=priceByKey.get(key),dirty=(values[key]??'')!==(old?.price_yer??'');return <TableCell key={key} className="min-w-28 ob-price-matrix-cell"><label className="grid gap-1"><span className="ob-price-matrix-region text-xs text-muted-foreground">{r.name} (ر.ي)</span><Input name={'price_'+key} aria-label={'سعر '+v.name+' في '+r.name} dir="ltr" inputMode="numeric" pattern="[1-9][0-9]{0,11}" required={!!old} maxLength={12} value={values[key]??''} onChange={e=>{setValues(prev=>({...prev,[key]:e.target.value}));setConfirmed(false)}} placeholder="غير مسعّر"/></label><input type="hidden" name="cell" value={key}/><input type="hidden" name={'expected_'+key} value={old?.price_yer??''}/><input type="hidden" name={'active_'+key} value={old?String(old.active):''}/><div className="flex flex-wrap gap-1">{old&&!old.active&&<Badge tone="neutral">معطّل</Badge>}{dirty&&<Badge tone="warning">معدّل</Badge>}</div></TableCell>})}</TableRow>)}</TableBody></Table>
 <p className="text-sm text-[var(--muted)]">الخانة الفارغة تعني عدم تحديد سعر جديد. الأسعار الجديدة نشطة، ولا تتغير حالة الأسعار الموجودة. تغيير منطقة لا يغير المناطق الأخرى.</p>
 <label className="operation-check"><Checkbox required name="confirmed" value="yes" checked={confirmed} onCheckedChange={v=>setConfirmed(v===true)}/> راجعت الأسعار ({changed} تغييرات)</label>
 <div className="flex flex-wrap gap-2"><Button variant="outline" type="button" onClick={()=>{setValues(Object.fromEntries(cells.map(c=>[c.key,c.old?.price_yer??''])));setConfirmed(false)}} disabled={!changed}><RotateCcw aria-hidden="true"/>تراجع عن التعديلات</Button><SubmitButton disabled={!changed||!confirmed}><Save aria-hidden="true"/>حفظ الأسعار</SubmitButton></div>
 </form>;
}
