'use client';
import {useId,useState} from 'react';
import {Input} from '../../components/ui/input';
import {Select} from '../../components/ui/select';
import {Textarea} from '../../components/ui/textarea';
import {Button} from '../../components/ui/button';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from '../../components/ui/card';
import {Badge} from '../../components/ui/badge';
import {Notice} from '../../components/ui/notice';
import {ClipboardCheck} from 'lucide-react';
import {postCount} from './actions';
import {displayDecimal} from '../../lib/display-decimal';
const latinDigits=(v:string)=>v.replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c<='٩'?1632:1776)));
export function CountForm({lotId,requestId,expected,record}:{lotId:string;requestId:string;expected:string;record:string}){
 const [operation,setOperation]=useState<'stocktake'|'damage'>('stocktake'),[quantity,setQuantity]=useState(expected);
 const operationId=useId();
 const old=Number(expected),n=Number(quantity),valid=/^\d{1,10}$/.test(quantity)&&Number.isSafeInteger(old)&&old>=0&&old<=1000000000&&Number.isSafeInteger(n)&&n>=0&&n<=1000000000&&(operation!=='damage'||n>0&&n<=old);
 const remaining=operation==='damage'?old-n:n,delta=remaining-old;
 return <form action={postCount} className="grid gap-3" onSubmit={e=>{if(!valid)e.preventDefault()}}><input type="hidden" name="request_id" value={requestId}/><input type="hidden" name="lot_id" value={lotId}/><input type="hidden" name="expected_quantity" value={expected}/><input type="hidden" name="counted_quantity" value={valid?String(remaining):''}/><Card className="gap-2"><CardHeader><CardDescription>الدفعة المحددة</CardDescription><CardTitle className="break-words text-base">{record}</CardTitle></CardHeader><CardContent><p className="text-sm text-muted-foreground">الرصيد المسجل</p><bdi className="text-2xl font-bold tabular-nums">{displayDecimal(expected)}</bdi></CardContent></Card><div className="grid gap-1.5"><label htmlFor={operationId}>العملية</label><Select id={operationId} aria-label="العملية" name="operation" value={operation} onChange={e=>{const next=e.target.value==='damage'?'damage':'stocktake';setOperation(next);setQuantity(next==='damage'?'':expected)}}><option value="stocktake">جرد فعلي</option><option value="damage">تالف</option></Select></div><label>{operation==='damage'?'كمية التالف':'الكمية الفعلية المتبقية'}<Input value={quantity} onChange={e=>setQuantity(latinDigits(e.target.value))} inputMode="numeric" required maxLength={10} aria-invalid={quantity!==''&&!valid}/></label>{valid?<Card className="gap-2" aria-live="polite"><CardHeader><CardTitle className="text-base">معاينة النتيجة</CardTitle></CardHeader><CardContent className="grid grid-cols-2 gap-2 text-sm"><div><p className="text-muted-foreground">الرصيد بعد العملية</p><bdi className="text-xl font-bold">{displayDecimal(remaining)}</bdi></div><div><p className="text-muted-foreground">فرق الحركة</p><Badge tone={delta===0?"neutral":"warning"}><bdi>{delta>0?'+':''}{displayDecimal(delta)}</bdi></Badge></div>{delta===0&&<p className="col-span-2 text-muted-foreground">لا يوجد فرق؛ لن تسجل حركة.</p>}</CardContent></Card>:quantity!==''&&<p role="alert" className="text-sm text-destructive">أدخل كمية صحيحة ضمن الرصيد المسموح.</p>}<label>السبب<Textarea name="reason" required maxLength={500} rows={2}/></label><Notice>يُتحقق من الرصيد المسجل عند الحفظ. إذا تغير الرصيد، يجب مراجعة الدفعة قبل إعادة المحاولة.</Notice><Button type="submit" disabled={!valid} pendingLabel="جارٍ تسجيل الحركة…"><ClipboardCheck aria-hidden="true"/>تأكيد الحركة</Button></form>
}
