'use client';
import {useState} from 'react';
import {Trash2} from 'lucide-react';
import {ledgerMicros,ledgerDisplay} from '@overback/validation';
import {Card,CardHeader,CardTitle,CardContent,CardDescription} from '../../components/ui/card';
import {Button} from '../../components/ui/button';
import {Input} from '../../components/ui/input';
import {ReceiptLookup} from './receipt-lookup';
type Amount={quantity:string;cost:string};
const normalizeNumber=(v:string)=>v.replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c<='٩'?1632:1776))).replace(/٫/g,'.');
export function purchaseLineTotal({quantity,cost}:Amount):bigint|null{
 if(!/^[1-9][0-9]{0,6}$/.test(quantity)||Number(quantity)>1000000||!/^\d{1,12}(\.\d{1,4})?$/.test(cost)||!/[1-9]/.test(cost))return null;
 return BigInt(quantity)*ledgerMicros(cost);
}
export function PurchaseLine({index,mode,initialVariant=null,lotCode,onRemove,onAmount,onVariant}:{index:number;mode:'receipt'|'plan';initialVariant?:{id:string;name:string}|null;lotCode?:string;onRemove?:()=>void;onAmount:(amount:bigint|null)=>void;onVariant?:(id:string)=>void}){
 const [amount,setAmount]=useState<Amount>({quantity:'',cost:''});
 const [receiptLot,setReceiptLot]=useState(lotCode??''),[expiresOn,setExpiresOn]=useState('');
 const update=(key:keyof Amount,value:string)=>{const next={...amount,[key]:normalizeNumber(value)};setAmount(next);onAmount(purchaseLineTotal(next))};
 const total=purchaseLineTotal(amount);
 const invalidQuantity=amount.quantity!==''&&(!/^[1-9][0-9]{0,6}$/.test(amount.quantity)||Number(amount.quantity)>1000000);
 const invalidCost=amount.cost!==''&&(!/^\d{1,12}(\.\d{1,4})?$/.test(amount.cost)||!/[1-9]/.test(amount.cost));
 return <Card className="gap-3" data-slot="purchase-line"><CardHeader className="flex flex-row items-center justify-between gap-2"><CardTitle className="text-base">{mode==='plan'?'البند ':'بند '}{index+1}</CardTitle>{onRemove&&<Button type="button" size="sm" variant="outline" aria-label={'إزالة البند '+(index+1)} onClick={onRemove}><Trash2 aria-hidden="true"/>إزالة</Button>}</CardHeader><CardContent className="grid gap-3 sm:grid-cols-2">
 <div className="sm:col-span-2"><ReceiptLookup kind="variant" name="variant_id" label={mode==='plan'?'متغير المنتج للبند '+(index+1):'متغير المنتج'} initial={initialVariant} onSelectionChange={onVariant}/></div>
 {mode==='receipt'&&<div className="grid gap-1 sm:col-span-2"><label>رقم الدفعة<Input name="lot_code" value={receiptLot} onChange={e=>setReceiptLot(e.target.value)} maxLength={100} required dir="ltr"/></label><small className="text-muted-foreground">رقم مقترح تلقائيًا، ويمكن استبداله برقم دفعة المورد.</small></div>}
 <label>الكمية<Input name="quantity" aria-invalid={invalidQuantity} value={amount.quantity} onChange={e=>update('quantity',e.target.value)} inputMode="numeric" pattern="[1-9][0-9]{0,6}" required dir="ltr" maxLength={7}/></label>
 <label>{mode==='plan'?'تكلفة الوحدة المتوقعة (ر.ي)':'تكلفة الوحدة بالريال اليمني'}<Input name="unit_cost_yer" aria-invalid={invalidCost} value={amount.cost} onChange={e=>update('cost',e.target.value)} inputMode="decimal" pattern="[0-9]{1,12}([.][0-9]{1,4})?" required maxLength={17} dir="ltr"/></label>
 {mode==='receipt'&&<label>انتهاء الصلاحية (اختياري)<Input name="expires_on" value={expiresOn} onChange={e=>setExpiresOn(e.target.value)} type="date" dir="ltr"/></label>}
 {(invalidQuantity||invalidCost)&&<p className="text-xs text-destructive sm:col-span-2" role="alert">{invalidQuantity?"الكمية عدد صحيح من 1 إلى 1,000,000. ":""}{invalidCost?"أدخل تكلفة موجبة بدقة لا تتجاوز أربع خانات عشرية.":""}</p>}
 <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-sm sm:col-span-2"><span className="text-muted-foreground">تكلفة البند المبدئية</span><bdi className="font-bold">{total===null?'—':ledgerDisplay(total)+' ر.ي'}</bdi></div>
 </CardContent></Card>;
}
export function PurchaseTotal({ids,totals}:{ids:number[];totals:Record<number,bigint|null>}){
 const complete=ids.every(id=>typeof totals[id]==='bigint');
 const sum=ids.reduce((total,id)=>total+(totals[id]??BigInt(0)),BigInt(0));
 return <Card><CardHeader><CardDescription>إجمالي التكلفة المبدئية · {ids.length} بند</CardDescription><CardTitle className="text-2xl tabular-nums"><bdi data-slot="purchase-total">{complete?ledgerDisplay(sum)+' ر.ي':'—'}</bdi></CardTitle></CardHeader><CardContent><p className="text-xs text-muted-foreground">{complete?'يتحقق الخادم من التكلفة والكميات قبل الحفظ.':'أكمل الكمية والتكلفة الصحيحتين لكل بند لعرض الإجمالي.'}</p></CardContent></Card>;
}
