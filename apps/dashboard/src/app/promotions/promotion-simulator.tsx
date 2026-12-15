'use client';
import {useState} from 'react';
import {Card} from '../../components/ui/card';
import {Input} from '../../components/ui/input';
import {Select} from '../../components/ui/select';
import {simulateDraft,type DraftKind} from '../../lib/promotion-simulation';
export function PromotionSimulator(){
 const [kind,setKind]=useState<DraftKind>('percentage'),[amount,setAmount]=useState('10'),[minimum,setMinimum]=useState('0'),[products,setProducts]=useState(''),[delivery,setDelivery]=useState('');
 const result=simulateDraft(kind,amount,minimum,products,delivery);
 return <Card className="grid gap-3"><div><h2 className="font-bold text-lg">محاكاة الخصم قبل اعتماده</h2><p className="text-sm text-[var(--muted)]">حاسبة تجريبية بالريال اليمني فقط. لا تحفظ حملة أو تعدّل طلباً أو تحجز مخزوناً.</p></div>
 <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
 <label>النوع<Select value={kind} onChange={e=>{const k=e.target.value as DraftKind;setKind(k);setAmount(k==='free_delivery'?'0':k==='percentage'?'10':'')}}><option value="percentage">نسبة مئوية</option><option value="fixed_yer">خصم ثابت</option><option value="free_delivery">توصيل مجاني</option></Select></label>
 <label>قيمة الخصم<Input inputMode="numeric" value={amount} onChange={e=>setAmount(e.target.value)} maxLength={12} disabled={kind==='free_delivery'}/></label>
 <label>الحد الأدنى للمنتجات<Input inputMode="numeric" value={minimum} onChange={e=>setMinimum(e.target.value)} maxLength={12}/></label>
 <label>إجمالي المنتجات<Input inputMode="numeric" value={products} onChange={e=>setProducts(e.target.value)} maxLength={12}/></label>
 <label>رسوم التوصيل<Input inputMode="numeric" value={delivery} onChange={e=>setDelivery(e.target.value)} maxLength={12}/></label></div>
 <div aria-live="polite" className="grid gap-2 rounded-xl border border-[var(--border)] p-4">{result?<><span>{result.eligible?'الحد الأدنى مستوفى':'الحد الأدنى غير مستوفى'}</span><span>الخصم: {result.discount} ر.ي</span><strong>الإجمالي بعد الخصم: {result.total} ر.ي</strong></>:<span>أدخل القيم الصحيحة لعرض المحاكاة.</span>}</div></Card>;
}
