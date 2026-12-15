'use client';
import {useEffect,useState} from 'react';
import {Checkbox} from '../../../components/ui/checkbox';
import {Button} from '../../../components/ui/button';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from '../../../components/ui/card';
import {Badge} from '../../../components/ui/badge';
import {Input} from '../../../components/ui/input';
import {SubmitButton} from '../../../components/ui/submit-button';
import {Table,TableHeader,TableRow,TableHead,TableBody,TableCell} from '../../../components/ui/table';
import {RotateCcw,Save,Search} from 'lucide-react';
import {saveBulkPrices} from './actions';
type Row={id:string;product:string;option:string;sku:string;price:string;active:boolean};
export function BulkPriceEditor({region,page,rows}:{region:string;page:number;rows:Row[]}){
 const original=()=>Object.fromEntries(rows.map(row=>[row.id,row.price]));
 const [values,setValues]=useState<Record<string,string>>(original),[confirmed,setConfirmed]=useState(false);
 const changed=rows.filter(row=>values[row.id]!==row.price).length;
 const [query,setQuery]=useState('');
 const visible=rows.filter(row=>[row.product,row.option,row.sku].some(value=>value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())));
 const visibleIds=new Set(visible.map(row=>row.id));
 const invalid=rows.some(row=>! /^[1-9][0-9]{0,11}$/.test(values[row.id]??row.price));
 useEffect(()=>{if(!changed)return;const guard=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',guard);return()=>window.removeEventListener('beforeunload',guard)},[changed]);
 return <form action={saveBulkPrices} className="grid gap-3" onSubmit={e=>{if(invalid||!confirmed||!changed)e.preventDefault()}}>
 <input type="hidden" name="region" value={region}/><input type="hidden" name="page" value={page}/>
 <Card><CardHeader><CardTitle className="text-base">أسعار الصفحة الحالية</CardTitle><CardDescription>ابحث داخل الصفحة وعدّل الأسعار المطلوبة. يحتفظ البحث بجميع التعديلات.</CardDescription></CardHeader><CardContent className="grid gap-2"><div className="flex items-center gap-2"><Search className="size-4 shrink-0 text-muted-foreground"/><Input aria-label="بحث في أسعار الصفحة" placeholder="المنتج أو رمز المخزون" value={query} onChange={e=>setQuery(e.target.value)} /></div><div className="flex flex-wrap gap-2"><Badge variant="secondary">{visible.length} من {rows.length} سعر</Badge><Badge variant="outline">{changed} تغييرات في الصفحة</Badge></div>{!visible.length&&<p className="text-sm text-muted-foreground">لا توجد نتائج مطابقة في هذه الصفحة.</p>}</CardContent></Card>
 <Table label="أسعار المنطقة" className="ob-price-matrix"><TableHeader><TableRow><TableHead scope="col">المنتج والخيار</TableHead><TableHead scope="col">السعر الحالي (ر.ي)</TableHead><TableHead scope="col">السعر الجديد (ر.ي)</TableHead></TableRow></TableHeader><TableBody>{rows.map(row=><TableRow key={row.id} className={visibleIds.has(row.id)?undefined:"!hidden"}><TableCell className="ob-price-matrix-title whitespace-normal"><strong className="block break-words">{row.product} — {row.option}</strong><small className="text-muted-foreground"><bdi>{row.sku}</bdi></small><div className="mt-1"><Badge tone={row.active?'success':'neutral'}>{row.active?'نشط':'غير نشط'}</Badge></div></TableCell><TableCell><span className="ob-price-matrix-region text-xs text-muted-foreground">السعر الحالي (ر.ي)</span><bdi>{row.price}</bdi></TableCell><TableCell className="ob-price-matrix-cell"><input type="hidden" name="variant_id" value={row.id}/><input type="hidden" name={'expected_'+row.id} value={row.price}/><label className="grid gap-1"><span className="ob-price-matrix-region text-xs text-muted-foreground">السعر الجديد (ر.ي)</span><Input name={'price_'+row.id} aria-label={'سعر '+row.product+' '+row.option+' '+row.sku} value={values[row.id]??row.price} onChange={e=>{setValues(prev=>({...prev,[row.id]:e.target.value}));setConfirmed(false)}} inputMode="numeric" pattern="[1-9][0-9]{0,11}" maxLength={12} required dir="ltr"/></label>{values[row.id]!==row.price&&<Badge tone="warning">معدّل</Badge>}</TableCell></TableRow>)}</TableBody></Table>
 <Card className="grid gap-3"><CardHeader><CardTitle className="text-base">مراجعة وحفظ</CardTitle><CardDescription>يشمل الحفظ جميع التعديلات في الصفحة، حتى الصفوف المخفية بالبحث.</CardDescription></CardHeader>{invalid&&<p role="alert" className="text-sm text-destructive">راجع الأسعار: يجب أن تكون أعداداً صحيحة موجبة لا تتجاوز 12 رقماً.</p>}<label className="operation-check"><Checkbox name="confirmed" value="yes" required checked={confirmed} onCheckedChange={v=>setConfirmed(v===true)}/>راجعت أسعار هذه المنطقة ({changed} تغييرات).</label><div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={!changed} onClick={()=>{setValues(original());setConfirmed(false)}}><RotateCcw aria-hidden="true"/>تراجع عن التعديلات</Button><SubmitButton disabled={!changed||!confirmed||invalid}><Save aria-hidden="true"/>حفظ التغييرات</SubmitButton></div></Card>
 </form>
}
