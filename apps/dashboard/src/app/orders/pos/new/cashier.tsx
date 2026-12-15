'use client';
import {Checkbox} from '../../../../components/ui/checkbox';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import Link from 'next/link';
import {Button} from '../../../../components/ui/button';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from '../../../../components/ui/card';
import {SaleBasket,SaleSearchResults} from '../../../../components/sale-basket';
import {Search,ScanBarcode,ShoppingBasket,ReceiptText} from 'lucide-react';
import {Input} from '../../../../components/ui/input';
import {Select} from '../../../../components/ui/select';
import {Notice} from '../../../../components/ui/notice';
import {ledgerMicros,ledgerDisplay,posSaleInputSchema} from '@overback/validation';
import {findCounterProducts,quoteCounterSale,confirmCounterSale} from '../actions';
import {claimCashierSession,type CashierSessionLease} from './cashier-session.mjs';
type SearchResult=Extract<Awaited<ReturnType<typeof findCounterProducts>>,{ok:true}>['rows'][number];
type Quote=Extract<Awaited<ReturnType<typeof quoteCounterSale>>,{ok:true}>['quote'];
type Pending=ReturnType<typeof posSaleInputSchema.parse>;
type Currency=Quote['currency'];
type Props={userId:string;regions:{id:string;name_ar:string}[];currencies:{code:Currency;name_ar:string}[];accounts:{id:string;label:string;currency_code:Currency}[]};
type Line=SearchResult&{quantity:number};
const money=(n:string)=>ledgerDisplay(ledgerMicros(n));
export function Cashier({userId,regions,currencies,accounts}:Props){
 const [region,setRegion]=useState(regions[0]?.id??''),[currency,setCurrency]=useState<Currency>(currencies.find(c=>c.code==='YER'&&accounts.some(a=>a.currency_code===c.code))?.code??currencies.find(c=>accounts.some(a=>a.currency_code===c.code))?.code??currencies[0]?.code??'YER');
 const [mode,setMode]=useState<'name'|'barcode'>('name'),[search,setSearch]=useState(''),[results,setResults]=useState<SearchResult[]>([]),[more,setMore]=useState(false),[lines,setLines]=useState<Line[]>([]);
 const [quote,setQuote]=useState<Quote|null>(null),[drawer,setDrawer]=useState(''),[confirmed,setConfirmed]=useState(false),[pending,setPending]=useState<Pending|null>(null),[receipt,setReceipt]=useState(''),[busy,setBusy]=useState(false),[ready,setReady]=useState(false),[message,setMessage]=useState('');
 const lock=useRef(false),scanInput=useRef<HTMLInputElement>(null);
 const storageKey='overback:pos:pending:v1:'+userId;
 const leaseRef=useRef<CashierSessionLease|null>(null);
 useEffect(()=>{
  setReady(false);
  setMessage('');
  const close=claimCashierSession(navigator.locks,storageKey,lease=>{
   try{
    const saved=localStorage.getItem(storageKey);
    if(saved){const parsed=posSaleInputSchema.safeParse(JSON.parse(saved));if(!parsed.success){setMessage('تعذر استعادة مرجع البيع السابق. راجع الإدارة قبل تسجيل بيع جديد.');return}setPending(parsed.data)}
    leaseRef.current=lease;setReady(true);
   }catch{setMessage('تعذر الوصول إلى حفظ مرجع العملية. لا يمكن تأكيد البيع بأمان.')}
  },reason=>setMessage(reason==='occupied'?'الكاشير مفتوح في تبويب آخر لهذا الحساب. أغلقه ثم أعد تحميل هذه الصفحة.':'هذا المتصفح لا يدعم حماية جلسة الكاشير. استخدم متصفحاً حديثاً عبر HTTPS.'),()=>{setReady(false);setMessage('تعذر تأمين جلسة الكاشير. أعد تحميل الصفحة.')});
  return ()=>{leaseRef.current=null;close()};
 },[storageKey]);

 const blocked=!ready||busy||!!pending||!!receipt;
 function invalidate(){setQuote(null);setDrawer('');setConfirmed(false)}
 function add(row:SearchResult){if(!row.in_stock)return;setLines(prev=>{const found=prev.find(l=>l.variant_id===row.variant_id);if(found)return prev.map(l=>l.variant_id===row.variant_id?{...l,quantity:Math.min(99,l.quantity+1)}:l);return prev.length<30?[...prev,{...row,quantity:1}]:prev});invalidate()}
 function adjust(id:string,delta:number){setLines(prev=>prev.map(l=>l.variant_id===id?{...l,quantity:Math.min(99,l.quantity+delta)}:l).filter(l=>l.quantity>0));invalidate()}
 function resetSelection(r:string,c:Currency){if(r===region&&c===currency)return;if(lines.length&&!window.confirm('تغيير المنطقة أو العملة يفرغ السلة لأن الأسعار تختلف. هل تريد المتابعة؟'))return;setRegion(r);setCurrency(c);setLines([]);setResults([]);setMore(false);invalidate();setMessage('')}
 async function find(e:FormEvent){e.preventDefault();if(blocked||lock.current||!search.trim())return;lock.current=true;setBusy(true);setMessage('');setResults([]);setMore(false);
 try{const r=await findCounterProducts({region_id:region,currency,mode,search});if(!r.ok){setMessage(r.error);return}if('ambiguous' in r&&r.ambiguous){setMessage('الرمز يطابق أكثر من خيار. ابحث بالاسم وحدد الخيار الصحيح.');return}setResults(r.rows);setMore(r.more);if(mode==='barcode'&&r.rows.length===1&&r.rows[0]?.in_stock){add(r.rows[0]);setSearch('')}else if(!r.rows.length)setMessage('لا توجد نتائج مطابقة.')}catch{setMessage('تعذر الاتصال بالخادم.')}finally{lock.current=false;setBusy(false);requestAnimationFrame(()=>scanInput.current?.focus())}}
 async function price(){if(blocked||lock.current||!lines.length)return;lock.current=true;setBusy(true);setMessage('');invalidate();
 try{const r=await quoteCounterSale({region_id:region,currency,lines:lines.map(l=>({variant_id:l.variant_id,quantity:l.quantity}))});if(r.ok){setQuote(r.quote);const options=accounts.filter(a=>a.currency_code===r.quote.currency);if(options.length===1)setDrawer(options[0]!.id)}else setMessage(r.error)}catch{setMessage('تعذر تسعير السلة.')}finally{lock.current=false;setBusy(false)}}
 async function submit(sale:Pending){const lease=leaseRef.current;if(lock.current||!lease?.isActive())return;lock.current=true;setBusy(true);setMessage('');
 try{ // Save before any network request. Never generate a new ID on uncertain response.
  const existing=localStorage.getItem(storageKey);
  if(existing){const p=posSaleInputSchema.safeParse(JSON.parse(existing));if(!p.success||JSON.stringify(p.data)!==JSON.stringify(sale)){setMessage('توجد عملية بيع أخرى معلقة. أعد تحميل الصفحة لاستعادتها.');return}}
  localStorage.setItem(storageKey,JSON.stringify(sale));setPending(sale);
  const r=await confirmCounterSale(sale);
  if(r.ok){setReceipt(r.id);if(lease.isActive())localStorage.removeItem(storageKey);setPending(null)}
  else if(r.rejected){if(lease.isActive())localStorage.removeItem(storageKey);setPending(null);invalidate();setMessage(r.error)}
  else setMessage(r.error);
 }catch{setMessage('لم تتأكد نتيجة العملية. لا تبدأ عملية جديدة؛ أعد المحاولة بنفس المرجع.')}finally{lock.current=false;setBusy(false)}}
 function start(){if(!leaseRef.current?.isActive()||!quote||!drawer||!confirmed||blocked)return;try{const sale=posSaleInputSchema.parse({id:crypto.randomUUID(),region_id:region,currency,lines:lines.map(l=>({variant_id:l.variant_id,quantity:l.quantity})),quote,cash_account_id:drawer,amount:quote.total_display});void submit(sale)}catch{setMessage('تعذر تجهيز العملية. تحقق من بيانات السلة.')}}
 const eligible=accounts.filter(a=>a.currency_code===currency);
 return <div className="grid gap-4">
 {message&&<Notice error>{message}</Notice>}
 {receipt?<Card className="grid gap-3"><CardHeader className="p-0"><CardTitle className="flex items-center gap-2"><ReceiptText aria-hidden="true" className="size-5"/>تم تسجيل البيع</CardTitle></CardHeader><Button asChild><Link href={'/orders/pos/receipt/'+receipt}>عرض وطباعة الإيصال</Link></Button><Button variant="outline" onClick={()=>{setReceipt('');setLines([]);setResults([]);setSearch('');setMore(false);invalidate();setMessage('')}}>بيع جديد</Button></Card>:pending?<Card className="grid gap-3"><Notice>هناك عملية لم تتأكد نتيجتها. لا تستلم مبلغاً إضافياً. أعد المحاولة بنفس المرجع للتحقق من تسجيلها.</Notice><p className="break-all">المرجع: <bdi>{pending.id}</bdi></p><p>{money(pending.amount)} {pending.currency}</p><Button disabled={busy||!ready} onClick={()=>void submit(pending)}>{busy?'جاري التحقق...':'إعادة محاولة العملية نفسها'}</Button><Button asChild variant="outline"><Link href={'/orders/pos/receipt/'+pending.id}>فحص الإيصال المسجل</Link></Button></Card>:<>
 <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
 <Card className="grid content-start gap-4">
 <CardHeader className="p-0"><CardTitle className="flex items-center gap-2 text-base"><ScanBarcode aria-hidden="true" className="size-5"/>البحث عن المنتجات</CardTitle></CardHeader>
 <div className="grid gap-3 sm:grid-cols-2"><label>منطقة التسعير<Select value={region} disabled={blocked||!regions.length} onChange={e=>resetSelection(e.target.value,currency)}>{regions.map(r=><option key={r.id} value={r.id}>{r.name_ar}</option>)}</Select></label><label>عملة البيع<Select value={currency} disabled={blocked} onChange={e=>resetSelection(region,e.target.value as Currency)}>{currencies.map(c=><option key={c.code} value={c.code}>{c.name_ar}</option>)}</Select></label></div>
 <form onSubmit={find} className="grid gap-2"><label>طريقة البحث<Select disabled={blocked} value={mode} onChange={e=>{setMode(e.target.value==='barcode'?'barcode':'name');setResults([]);setMore(false);setSearch('')}}><option value="name">اسم المنتج أو SKU</option><option value="barcode">مسح باركود أو SKU مطابق</option></Select></label><label>{mode==='barcode'?'امسح ملصق الصنف أو اكتب الرمز':'البحث عن المنتج'}<Input ref={scanInput} autoComplete="off" value={search} disabled={blocked} onChange={e=>setSearch(e.target.value)} maxLength={64}/></label><Button type="submit" disabled={blocked||!region||!search.trim()}><Search aria-hidden="true"/>{busy?'جاري العمل...':'بحث'}</Button></form>
 {more&&<Notice>تم عرض 24 نتيجة. ضيّق البحث لإظهار المنتجات الأخرى.</Notice>}
 <SaleSearchResults rows={results} lines={lines} currency={currency} disabled={blocked} onAdd={add} addLabel="إضافة للسلة"/>
 </Card>
 <Card className="grid content-start gap-3 lg:sticky lg:top-20 lg:self-start"><CardHeader className="p-0"><CardTitle className="flex items-center gap-2 text-base"><ShoppingBasket aria-hidden="true" className="size-5"/>سلة الكاشير ({lines.length})</CardTitle></CardHeader>
 <SaleBasket lines={lines} currency={currency} disabled={blocked} onAdjust={adjust}/>
 <Button disabled={blocked||!lines.length||!eligible.length} onClick={()=>void price()}>تسعير السلة والتحقق من المخزون</Button>
 {!eligible.length&&<Notice>لا يوجد صندوق نقدي نشط بهذه العملة.</Notice>}
 {quote&&<><Notice>تم التحقق من السعر والمخزون. يعاد التحقق منهما عند تسجيل البيع.</Notice><div className="grid gap-1">{quote.lines.map(l=><div className="flex justify-between gap-2 text-sm" key={l.variant_id}><span>{l.product_name} × {l.quantity}</span><bdi>{ledgerDisplay(ledgerMicros(l.unit_display)*BigInt(l.quantity))}</bdi></div>)}</div><Card className="bg-muted/30"><CardHeader><CardDescription>المبلغ المستحق بعد التحقق</CardDescription><CardTitle className="text-2xl tabular-nums"><bdi>{money(quote.total_display)} {quote.currency}</bdi></CardTitle></CardHeader><CardContent className="text-xs text-muted-foreground">الدفع نقدًا بالعملة المحددة.</CardContent></Card><label>صندوق الاستلام<Select disabled={blocked} value={drawer} onChange={e=>{setDrawer(e.target.value);setConfirmed(false)}}><option value="">اختر الصندوق</option>{eligible.map(a=><option value={a.id} key={a.id}>{a.label}</option>)}</Select></label><label className="flex items-center gap-2"><Checkbox disabled={blocked} checked={confirmed} onCheckedChange={nextChecked=>setConfirmed((nextChecked===true))}/>استلمت كامل المبلغ نقداً بالعملة المحددة.</label><Button disabled={blocked||!drawer||!confirmed} onClick={start}>تأكيد البيع وإصدار الإيصال</Button></>}
 </Card></div></>}
 </div>
}
