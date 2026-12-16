'use client';
import {Input} from '../../../components/ui/input';
import {NativeSelect} from '../../../components/ui/native-select';
import {useState} from 'react';
import {Button} from '../../../components/ui/button';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from '../../../components/ui/card';
import {Badge} from '../../../components/ui/badge';
import {Notice} from '../../../components/ui/notice';
import {Printer,Minus,Plus} from 'lucide-react';
import {barcodeLabel} from '../../../lib/barcode-label';
export function BarcodePrint({name,sku,barcode,active}:{name:string;sku:string;barcode:string|null;active:boolean}){
 const [kind,setKind]=useState<'barcode'|'sku'>(barcode?'barcode':'sku'),[count,setCount]=useState(1);
 const symbol=barcodeLabel(kind==='barcode'?barcode??'':sku);
 return <><section className="label-print-controls"><Card><CardHeader><div className="flex flex-wrap items-center justify-between gap-2"><CardTitle>{name}</CardTitle><Badge tone={active?"success":"neutral"}>{active?"نشط":"غير نشط"}</Badge></div><CardDescription><bdi>{sku}</bdi></CardDescription></CardHeader><CardContent className="grid gap-3"><Notice>ملصقات داخلية Code 128. اطبع بالحجم الفعلي 100% واختبر القارئ قبل الاستخدام. لا يُنشأ رقم GS1 جديد.</Notice><label>الرمز<NativeSelect value={kind} onChange={e=>setKind(e.target.value==='barcode'?'barcode':'sku')}><option value="sku">SKU</option>{barcode&&<option value="barcode">الباركود المسجل</option>}</NativeSelect></label><div className="grid gap-2"><label htmlFor="label-copy-count">عدد النسخ</label><div className="flex items-center gap-2"><Button variant="outline" size="icon" type="button" aria-label="تقليل عدد النسخ" disabled={count<=1} onClick={()=>setCount(n=>n-1)}><Minus/></Button><Input id="label-copy-count" className="max-w-24 text-center" type="number" min={1} max={20} value={count} onChange={e=>setCount(Math.max(1,Math.min(20,Math.trunc(Number(e.target.value)||1))))}/><Button variant="outline" size="icon" type="button" aria-label="زيادة عدد النسخ" disabled={count>=20} onClick={()=>setCount(n=>n+1)}><Plus/></Button></div></div><Button type="button" disabled={!symbol} onClick={()=>window.print()}><Printer aria-hidden="true"/>طباعة {count} ملصق</Button>{!symbol&&<Notice error>الرمز غير مدعوم للطباعة الحالية؛ الحد 40 حرفاً أو رقماً من الرموز المعتمدة.</Notice>}</CardContent></Card><div className="flex items-center justify-between"><h2 className="text-base font-bold">معاينة الملصقات</h2><Badge variant="secondary">{count} نسخة</Badge></div></section>
 {symbol&&<div className="label-sheet">{Array.from({length:count},(_,i)=><article className="label-print-item" key={i}><strong>{name}</strong><svg role="img" aria-label={'Code 128 '+symbol.value} viewBox={'0 0 '+symbol.modules+' 72'} width={symbol.modules*.33+'mm'} height="24mm" preserveAspectRatio="none" shapeRendering="crispEdges"><rect width={symbol.modules} height={72} fill="white"/>{symbol.bars.map(b=><rect key={b.x} x={b.x} y={0} width={b.width} height={72} fill="black"/>)}</svg><bdi>{symbol.value}</bdi><small><bdi>SKU: {sku}</bdi></small></article>)}</div>}</>;
}
