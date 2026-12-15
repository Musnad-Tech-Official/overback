'use client';
import {Input} from '../../../components/ui/input';
import {NativeSelect} from '../../../components/ui/native-select';
import {useState} from 'react';
import {Button} from '../../../components/ui/button';
import {barcodeLabel} from '../../../lib/barcode-label';
export function BarcodePrint({name,sku,barcode,active}:{name:string;sku:string;barcode:string|null;active:boolean}){
 const [kind,setKind]=useState<'barcode'|'sku'>(barcode?'barcode':'sku'),[count,setCount]=useState(1);
 const symbol=barcodeLabel(kind==='barcode'?barcode??'':sku);
 return <><section className="label-print-controls"><p>ملصقات داخلية Code 128، تحفظ الرمز الحالي كما هو. لا تُنشئ رقماً تجارياً GS1. اختر «مسح باركود أو SKU مطابق» في نقطة البيع. اطبع بالحجم الفعلي 100% واختبر القارئ قبل الاستخدام.</p>{!active&&<p role="status">هذا المتغير غير نشط.</p>}<label>الرمز<NativeSelect value={kind} onChange={e=>setKind(e.target.value==='barcode'?'barcode':'sku')}><option value="sku">SKU</option>{barcode&&<option value="barcode">الباركود المسجل</option>}</NativeSelect></label><label>عدد النسخ<Input type="number" min={1} max={20} value={count} onChange={e=>setCount(Math.max(1,Math.min(20,Math.trunc(Number(e.target.value)||1))))}/></label><Button type="button" disabled={!symbol} onClick={()=>window.print()}>طباعة الملصقات</Button>{!symbol&&<p role="alert">الرمز غير مدعوم للطباعة الحالية؛ الحد 40 حرفاً أو رقماً من الرموز المعتمدة.</p>}</section>
 {symbol&&<div className="label-sheet">{Array.from({length:count},(_,i)=><article className="label-print-item" key={i}><strong>{name}</strong><svg role="img" aria-label={'Code 128 '+symbol.value} viewBox={'0 0 '+symbol.modules+' 72'} width={symbol.modules*.33+'mm'} height="24mm" preserveAspectRatio="none" shapeRendering="crispEdges"><rect width={symbol.modules} height={72} fill="white"/>{symbol.bars.map(b=><rect key={b.x} x={b.x} y={0} width={b.width} height={72} fill="black"/>)}</svg><bdi>{symbol.value}</bdi><small><bdi>SKU: {sku}</bdi></small></article>)}</div>}</>;
}
