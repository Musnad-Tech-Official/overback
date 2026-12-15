'use client';
import {useState} from 'react';
import {Checkbox} from '../../../components/ui/checkbox';
import {Button} from '../../../components/ui/button';
import {Card} from '../../../components/ui/card';
import {Badge} from '../../../components/ui/badge';
import {Input} from '../../../components/ui/input';
import {SubmitButton} from '../../../components/ui/submit-button';
import {Table,TableHeader,TableRow,TableHead,TableBody,TableCell} from '../../../components/ui/table';
import {RotateCcw,Save} from 'lucide-react';
import {saveBulkPrices} from './actions';
type Row={id:string;product:string;option:string;sku:string;price:string;active:boolean};
export function BulkPriceEditor({region,page,rows}:{region:string;page:number;rows:Row[]}){
 const original=()=>Object.fromEntries(rows.map(row=>[row.id,row.price]));
 const [values,setValues]=useState<Record<string,string>>(original),[confirmed,setConfirmed]=useState(false);
 const changed=rows.filter(row=>values[row.id]!==row.price).length;
 return <form action={saveBulkPrices} className="grid gap-3">
 <input type="hidden" name="region" value={region}/><input type="hidden" name="page" value={page}/>
 <Table label="أسعار المنطقة" className="ob-price-matrix"><TableHeader><TableRow><TableHead scope="col">المنتج والخيار</TableHead><TableHead scope="col">السعر الحالي (ر.ي)</TableHead><TableHead scope="col">السعر الجديد (ر.ي)</TableHead></TableRow></TableHeader><TableBody>{rows.map(row=><TableRow key={row.id}><TableCell className="ob-price-matrix-title whitespace-normal"><strong className="block break-words">{row.product} — {row.option}</strong><small className="text-muted-foreground"><bdi>{row.sku}</bdi></small><div className="mt-1"><Badge tone={row.active?'success':'neutral'}>{row.active?'نشط':'غير نشط'}</Badge></div></TableCell><TableCell><span className="ob-price-matrix-region text-xs text-muted-foreground">السعر الحالي (ر.ي)</span><bdi>{row.price}</bdi></TableCell><TableCell className="ob-price-matrix-cell"><input type="hidden" name="variant_id" value={row.id}/><input type="hidden" name={'expected_'+row.id} value={row.price}/><label className="grid gap-1"><span className="ob-price-matrix-region text-xs text-muted-foreground">السعر الجديد (ر.ي)</span><Input name={'price_'+row.id} aria-label={'سعر '+row.product+' '+row.option+' '+row.sku} value={values[row.id]??row.price} onChange={e=>{setValues(prev=>({...prev,[row.id]:e.target.value}));setConfirmed(false)}} inputMode="numeric" pattern="[1-9][0-9]{0,11}" maxLength={12} required dir="ltr"/></label>{values[row.id]!==row.price&&<Badge tone="warning">معدّل</Badge>}</TableCell></TableRow>)}</TableBody></Table>
 <Card className="grid gap-3"><label className="operation-check"><Checkbox name="confirmed" value="yes" required checked={confirmed} onCheckedChange={v=>setConfirmed(v===true)}/>راجعت أسعار هذه المنطقة ({changed} تغييرات).</label><div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={!changed} onClick={()=>{setValues(original());setConfirmed(false)}}><RotateCcw aria-hidden="true"/>تراجع عن التعديلات</Button><SubmitButton disabled={!changed||!confirmed}><Save aria-hidden="true"/>حفظ التغييرات</SubmitButton></div></Card>
 </form>
}
