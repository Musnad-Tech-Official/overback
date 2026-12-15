'use client';
import {useId,useState} from 'react';
import {Input} from '../../components/ui/input';
import {Select} from '../../components/ui/select';
import {Textarea} from '../../components/ui/textarea';
import {Button} from '../../components/ui/button';
import {postCount} from './actions';
import {displayDecimal} from '../../lib/display-decimal';
const latinDigits=(v:string)=>v.replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c<='٩'?1632:1776)));
export function CountForm({lotId,requestId,expected,record}:{lotId:string;requestId:string;expected:string;record:string}){
 const [operation,setOperation]=useState<'stocktake'|'damage'>('stocktake'),[quantity,setQuantity]=useState(expected);
 const operationId=useId();
 const old=Number(expected),n=Number(quantity),valid=/^\d{1,10}$/.test(quantity)&&Number.isSafeInteger(old)&&old>=0&&old<=1000000000&&Number.isSafeInteger(n)&&n>=0&&n<=1000000000&&(operation!=='damage'||n>0&&n<=old);
 const remaining=operation==='damage'?old-n:n,delta=remaining-old;
 return <form action={postCount} className="grid gap-3"><input type="hidden" name="request_id" value={requestId}/><input type="hidden" name="lot_id" value={lotId}/><input type="hidden" name="expected_quantity" value={expected}/><input type="hidden" name="counted_quantity" value={valid?String(remaining):''}/><div className="rounded-lg border p-3"><strong>{record}</strong><p className="text-sm text-muted-foreground">الرصيد المسجل: <bdi>{displayDecimal(expected)}</bdi></p></div><div className="grid gap-1.5"><label htmlFor={operationId}>العملية</label><Select id={operationId} aria-label="العملية" name="operation" value={operation} onChange={e=>{const next=e.target.value==='damage'?'damage':'stocktake';setOperation(next);setQuantity(next==='damage'?'':expected)}}><option value="stocktake">جرد فعلي</option><option value="damage">تالف</option></Select></div><label>{operation==='damage'?'كمية التالف':'الكمية الفعلية المتبقية'}<Input value={quantity} onChange={e=>setQuantity(latinDigits(e.target.value))} inputMode="numeric" required maxLength={10} aria-invalid={quantity!==''&&!valid}/></label>{valid?<div className="grid gap-1 rounded-lg border p-3 text-sm" aria-live="polite"><p>الرصيد بعد العملية: <bdi>{displayDecimal(remaining)}</bdi></p><p>فرق الحركة: <bdi>{delta>0?'+':''}{displayDecimal(delta)}</bdi></p>{delta===0&&<p className="text-muted-foreground">لا يوجد فرق؛ لن تسجل حركة.</p>}</div>:quantity!==''&&<p role="alert" className="text-sm text-destructive">أدخل كمية صحيحة ضمن الرصيد المسموح.</p>}<label>السبب<Textarea name="reason" required maxLength={500} rows={2}/></label><Button type="submit" disabled={!valid} pendingLabel="جارٍ تسجيل الحركة…">تأكيد الحركة</Button></form>
}
