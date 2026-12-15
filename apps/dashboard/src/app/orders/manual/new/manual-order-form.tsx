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
import {idSchema,manualOrderInputSchema,ledgerDisplay,ledgerMicros} from '@overback/validation';
import {claimCashierSession,type CashierSessionLease} from '../../pos/new/cashier-session.mjs';
import {searchManualProducts,quoteManual,createManual,checkManual,manualDestinations} from '../actions';
type Row=Extract<Awaited<ReturnType<typeof searchManualProducts>>,{ok:true}>['rows'][number];
type Quote=Extract<Awaited<ReturnType<typeof quoteManual>>,{ok:true}>['quote'];
type Pending=ReturnType<typeof manualOrderInputSchema.parse>;
type Currency=Quote['currency'];
type Props={userId:string;transfersEnabled:boolean;cashCurrencies:Currency[];regions:{id:string;name_ar:string}[];currencies:{code:Currency;name_ar:string}[];areas:{id:string;name_ar:string;region_id:string}[]};
const money=(v:string)=>ledgerDisplay(ledgerMicros(v));
export function ManualOrderForm({userId,regions,currencies,areas,cashCurrencies,transfersEnabled}:Props){
 const [region,setRegion]=useState(regions[0]?.id??''),[area,setArea]=useState(''),[currency,setCurrency]=useState<Currency>((currencies.find(c=>cashCurrencies.includes(c.code))??currencies[0])?.code??'YER'),[source,setSource]=useState<'phone'|'whatsapp'>('phone');
 const [method,setMethod]=useState<'cash'|'transfer'>(transfersEnabled&&!currencies.some(c=>cashCurrencies.includes(c.code))?'transfer':'cash'),[destination,setDestination]=useState(''),[destinations,setDestinations]=useState<Extract<Awaited<ReturnType<typeof manualDestinations>>,{ok:true}>['rows']>([]),[destinationsLoading,setDestinationsLoading]=useState(false);
 const [recipient,setRecipient]=useState(''),[phone,setPhone]=useState(''),[details,setDetails]=useState('');
 const [search,setSearch]=useState(''),[mode,setMode]=useState<'name'|'barcode'>('name'),[results,setResults]=useState<Row[]>([]),[more,setMore]=useState(false),[lines,setLines]=useState<(Row&{quantity:number})[]>([]);
 const [quote,setQuote]=useState<Quote|null>(null),[confirmed,setConfirmed]=useState(false),[pending,setPending]=useState<Pending|null>(null),[reference,setReference]=useState(''),[created,setCreated]=useState(''),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const leaseRef=useRef<CashierSessionLease|null>(null),lock=useRef(false);
 // Only the opaque reference survives a closed tab. Contact data is confined to
 // the current tab's sessionStorage, removed after a known result.
 const marker='overback:manual-order:pending:v1:'+userId;
 const payloadKey=marker+':payload';
 useEffect(()=>{
  const close=claimCashierSession(navigator.locks,marker,lease=>{
   try{
    const id=localStorage.getItem(marker),raw=sessionStorage.getItem(payloadKey);
    if(id){const parsed=idSchema.safeParse(id);if(!parsed.success)throw Error('invalid reference');setReference(parsed.data);
     if(raw){const v=manualOrderInputSchema.safeParse(JSON.parse(raw));if(v.success&&v.data.id===id)setPending(v.data)}
    }else if(raw){const v=manualOrderInputSchema.safeParse(JSON.parse(raw));if(!v.success)throw Error('invalid payload');localStorage.setItem(marker,v.data.id);setReference(v.data.id);setPending(v.data)}
    leaseRef.current=lease;setReady(true);
   }catch{setMessage('تعذر استعادة العملية السابقة. راجع الإدارة قبل تسجيل طلب جديد.')}
  },reason=>setMessage(reason==='occupied'?'واجهة الطلب اليدوي مفتوحة في تبويب آخر. أغلقه ثم أعد التحميل.':'استخدم متصفحاً حديثاً عبر HTTPS.'),()=>{setReady(false);setMessage('تعذر حماية جلسة الطلب.')});
  return ()=>{leaseRef.current=null;close()};
 },[marker,payloadKey]);
 const blocked=!ready||busy||!!reference||!!created;
 const availableCurrencies=method==='cash'?currencies.filter(c=>cashCurrencies.includes(c.code)):transfersEnabled?currencies:[];
 const canPay=availableCurrencies.some(c=>c.code===currency)&&(method==='cash'||(transfersEnabled&&destinations.some(d=>d.id===destination&&d.currency_code===currency&&(d.region_id===null||d.region_id===region))));
 function chooseMethod(next:'cash'|'transfer'){if(next===method)return;const nextOptions=next==='cash'?currencies.filter(c=>cashCurrencies.includes(c.code)):currencies;if(lines.length&&!nextOptions.some(c=>c.code===currency)&&!window.confirm('تغيير طريقة الدفع يتطلب تغيير العملة وتفريغ السلة. هل تريد المتابعة؟'))return;setMethod(next);setDestination('');setDestinations([]);const options=next==='cash'?currencies.filter(c=>cashCurrencies.includes(c.code)):currencies;if(!options.some(c=>c.code===currency)){setCurrency(options[0]?.code??'YER');setLines([]);setResults([]);setMore(false)}invalidate()}
 useEffect(()=>{let disposed=false;setDestination('');setDestinations([]);setConfirmed(false);setDestinationsLoading(false);if(transfersEnabled&&method==='transfer'&&region){setDestinationsLoading(true);void manualDestinations(region,currency).then(r=>{if(disposed)return;if(r.ok){setDestinations(r.rows);if(r.rows.length===1)setDestination(r.rows[0]!.id)}else setMessage(r.error)}).catch(()=>{if(!disposed)setMessage('تعذر تحميل حسابات التحويل.')}).finally(()=>{if(!disposed)setDestinationsLoading(false)})}return ()=>{disposed=true}},[method,region,currency,transfersEnabled]);
 function invalidate(){setQuote(null);setConfirmed(false)}
 function add(row:Row){if(!row.in_stock)return;setLines(prev=>prev.some(l=>l.variant_id===row.variant_id)?prev.map(l=>l.variant_id===row.variant_id?{...l,quantity:Math.min(l.quantity+1,99)}:l):prev.length<30?[...prev,{...row,quantity:1}]:prev);invalidate()}
 function changeQty(id:string,delta:number){setLines(prev=>prev.map(l=>l.variant_id===id?{...l,quantity:Math.min(99,l.quantity+delta)}:l).filter(l=>l.quantity>0));invalidate()}
 async function find(e:FormEvent){e.preventDefault();if(blocked||lock.current||!region||!search.trim())return;lock.current=true;setBusy(true);setMessage('');setResults([]);setMore(false);try{const r=await searchManualProducts({region_id:region,currency,mode,search});if(!r.ok){setMessage(r.error);return}if('ambiguous' in r&&r.ambiguous){setMessage('الرمز يطابق أكثر من خيار. ابحث بالاسم وحدد الخيار الصحيح.');return}setResults(r.rows);setMore(r.more);if(mode==='barcode'&&r.rows.length===1&&r.rows[0]?.in_stock){add(r.rows[0]);setSearch('')}else if(!r.rows.length)setMessage('لا توجد نتائج مطابقة.')}catch{setMessage('تعذر الاتصال بالخادم.')}finally{lock.current=false;setBusy(false)}}
 async function price(){if(blocked||lock.current||!area||!lines.length)return;lock.current=true;setBusy(true);setMessage('');invalidate();
 try{const r=await quoteManual({id:crypto.randomUUID(),area_id:area,currency,lines:lines.map(l=>({variant_id:l.variant_id,quantity:l.quantity}))});if(r.ok&&r.quote.region_id===region)setQuote(r.quote);else setMessage(r.ok?'منطقة التسعير لا تطابق الطلب.':r.error)}catch{setMessage('تعذر التسعير.')}finally{lock.current=false;setBusy(false)}}
 function clear(lease:CashierSessionLease,id:string){if(lease.isActive()&&localStorage.getItem(marker)===id){sessionStorage.removeItem(payloadKey);localStorage.removeItem(marker)}}
 async function submit(v:Pending){const lease=leaseRef.current;if(!lease?.isActive()||lock.current)return;lock.current=true;setBusy(true);setMessage('');
 try{const old=localStorage.getItem(marker);if(old&&old!==v.id){setMessage('توجد عملية أخرى معلقة. أعد تحميل الصفحة.');return}
  sessionStorage.setItem(payloadKey,JSON.stringify(v));localStorage.setItem(marker,v.id);setReference(v.id);setPending(v);
  const r=await createManual(v);
  if(r.ok){clear(lease,v.id);setPending(null);setReference('');setCreated(r.id)}
  else if(r.rejected){clear(lease,v.id);setPending(null);setReference('');invalidate();setMessage(r.error)}
  else setMessage(r.error);
 }catch{setMessage('لم تتأكد نتيجة العملية. لا تنشئ طلباً جديداً قبل التحقق.')}finally{lock.current=false;setBusy(false)}}
 async function check(){const lease=leaseRef.current;if(!lease?.isActive()||lock.current||!reference)return;lock.current=true;setBusy(true);setMessage('');
 try{const r=await checkManual(reference);if(r.ok&&r.id===reference){clear(lease,reference);setCreated(r.id);setReference('');setPending(null)}else setMessage(r.ok?'لم يظهر الطلب في السجل بعد. أعد المحاولة بالمرجع نفسه؛ إذا فقدت بيانات العملية راجع الإدارة.':r.error)}catch{setMessage('تعذر التحقق.')}finally{lock.current=false;setBusy(false)}}
 function start(){if(blocked||!quote||!confirmed||!canPay)return;const v=manualOrderInputSchema.safeParse({id:quote.address_id,area_id:area,currency,lines:lines.map(l=>({variant_id:l.variant_id,quantity:l.quantity})),source,recipient,phone:phone.trim(),details,destination_id:method==='transfer'?destination:null,quote});if(!v.success){setMessage('تحقق من اسم المستلم ورقم الهاتف والعنوان.');return}void submit(v.data)}
 return <div className="grid gap-4">
 {message&&<Notice error>{message}</Notice>}
 {created?<Card className="grid gap-3"><CardHeader className="p-0"><CardTitle className="flex items-center gap-2"><ReceiptText aria-hidden="true" className="size-5"/>تم إنشاء الطلب وحجز المخزون</CardTitle></CardHeader><p>تم تسجيل الطلب. افتح تفاصيله لإكمال الدفع أو التجهيز بحسب طريقة الدفع المسجلة.</p><Button asChild><Link href={'/orders?order='+created}>عرض الطلب</Link></Button><Button variant="outline" onClick={()=>{setCreated('');setLines([]);setResults([]);setSearch('');setMore(false);setMessage('');setRecipient('');setPhone('');setDetails('');invalidate()}}>طلب جديد</Button></Card>:reference?<Card className="grid gap-3"><Notice>توجد عملية غير مؤكدة. لا تعِد إدخال الطلب بمعرف جديد.</Notice><p className="break-all"><bdi>{reference}</bdi></p><Button disabled={!ready||busy} onClick={()=>void check()}>التحقق من سجل الطلبات</Button>{pending?<Button disabled={!ready||busy} variant="outline" onClick={()=>void submit(pending)}>إعادة المحاولة بالمرجع نفسه</Button>:<Notice>بيانات العملية غير متاحة في هذا التبويب. تحقق من السجل وراجع الإدارة إن لم يظهر الطلب.</Notice>}</Card>:<>
 <Card className="grid gap-3"><CardHeader className="p-0"><CardTitle className="text-base">بيانات العميل والتوصيل</CardTitle></CardHeader><div className="grid gap-3 sm:grid-cols-2">
 <label>مصدر الطلب<Select aria-label="مصدر الطلب" disabled={blocked} value={source} onChange={e=>{setSource(e.target.value==='whatsapp'?'whatsapp':'phone');setConfirmed(false)}}><option value="phone">الهاتف</option><option value="whatsapp">واتساب</option></Select></label>
 <label>اسم المستلم<Input disabled={blocked} value={recipient} maxLength={100} onChange={e=>{setRecipient(e.target.value);setConfirmed(false)}}/></label>
 <label>رقم الهاتف<Input disabled={blocked} type="tel" dir="ltr" value={phone} maxLength={16} onChange={e=>{setPhone(e.target.value);setConfirmed(false)}}/></label>
 <label>منطقة التسعير<Select aria-label="منطقة التسعير" disabled={blocked} value={region} onChange={e=>{if(e.target.value===region)return;if(lines.length&&!window.confirm('تغيير المنطقة يفرغ السلة لأن الأسعار تختلف. هل تريد المتابعة؟'))return;setRegion(e.target.value);setArea('');setDestination('');setDestinations([]);setResults([]);setMore(false);setLines([]);invalidate()}}>{regions.map(r=><option key={r.id} value={r.id}>{r.name_ar}</option>)}</Select></label>
 <label>منطقة التوصيل<Select aria-label="منطقة التوصيل" disabled={blocked} value={area} onChange={e=>{setArea(e.target.value);invalidate()}}><option value="">اختر المنطقة</option>{areas.filter(a=>a.region_id===region).map(a=><option key={a.id} value={a.id}>{a.name_ar}</option>)}</Select></label>
 <label>العملة<Select aria-label="العملة" disabled={blocked} value={currency} onChange={e=>{if(e.target.value===currency)return;if(lines.length&&!window.confirm('تغيير العملة يفرغ السلة. هل تريد المتابعة؟'))return;setCurrency(e.target.value as Currency);setDestination('');setDestinations([]);setResults([]);setMore(false);setLines([]);invalidate()}}>{availableCurrencies.map(c=><option key={c.code} value={c.code}>{c.name_ar}</option>)}</Select></label>
 <label className="sm:col-span-2">العنوان بالتفصيل<Input disabled={blocked} value={details} maxLength={500} onChange={e=>{setDetails(e.target.value);setConfirmed(false)}}/></label></div><label>طريقة الدفع<Select aria-label="طريقة الدفع" disabled={blocked} value={method} onChange={e=>chooseMethod(e.target.value==='transfer'?'transfer':'cash')}><option value="cash" disabled={!currencies.some(c=>cashCurrencies.includes(c.code))}>نقداً عند الاستلام</option>{transfersEnabled&&<option value="transfer">تحويل بنكي أو محفظة</option>}</Select></label>{method==='transfer'&&<><label>حساب التحويل<Select aria-label="حساب التحويل" disabled={blocked||destinationsLoading} value={destination} onChange={e=>{setDestination(e.target.value);setConfirmed(false)}}><option value="">اختر الحساب</option>{destinations.map(d=><option key={d.id} value={d.id}>{d.provider} — {d.beneficiary} — {d.account_number}</option>)}</Select></label>{destinationsLoading?<p role="status" className="text-sm text-muted-foreground">جارٍ تحميل حسابات التحويل…</p>:!destinations.length&&<Notice>لا توجد حسابات متاحة أو التحويل غير مفعّل.</Notice>}</>}</Card>
 <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]"><Card className="grid content-start gap-3"><CardHeader className="p-0"><CardTitle className="flex items-center gap-2 text-base"><ScanBarcode aria-hidden="true" className="size-5"/>المنتجات</CardTitle></CardHeader><form onSubmit={find} className="grid gap-2"><label>البحث بواسطة<Select aria-label="البحث بواسطة" disabled={blocked} value={mode} onChange={e=>{setMode(e.target.value==='barcode'?'barcode':'name');setResults([]);setSearch('');setMore(false)}}><option value="name">الاسم أو SKU</option><option value="barcode">مسح باركود أو SKU مطابق</option></Select></label><Input disabled={blocked} aria-label="بحث المنتجات" autoComplete="off" value={search} maxLength={64} onChange={e=>setSearch(e.target.value)}/><Button type="submit" disabled={blocked||!search.trim()||!region||!availableCurrencies.length}><Search aria-hidden="true"/>بحث</Button></form>{more&&<Notice>تم عرض 24 نتيجة. ضيّق البحث.</Notice>}<SaleSearchResults rows={results} lines={lines} currency={currency} disabled={blocked} onAdd={add} addLabel="إضافة"/></Card>
 <Card className="grid content-start gap-3 lg:sticky lg:top-20 lg:self-start"><CardHeader className="p-0"><CardTitle className="flex items-center gap-2 text-base"><ShoppingBasket aria-hidden="true" className="size-5"/>ملخص الطلب</CardTitle></CardHeader><SaleBasket lines={lines} currency={currency} disabled={blocked} onAdjust={changeQty}/><Button disabled={blocked||!area||!lines.length||!availableCurrencies.length} onClick={()=>void price()}>احتساب السعر ورسوم التوصيل</Button>{quote&&<><Card className="bg-muted/30"><CardHeader><CardDescription>إجمالي الطلب بعد التحقق</CardDescription><CardTitle className="text-2xl tabular-nums"><bdi>{money(quote.total_display)} {quote.currency}</bdi></CardTitle></CardHeader><CardContent className="grid gap-2 text-sm"><div className="flex justify-between gap-2"><span>المنتجات</span><bdi>{money(quote.products_display)} {quote.currency}</bdi></div><div className="flex justify-between gap-2"><span>التوصيل</span><bdi>{money(quote.delivery_display)} {quote.currency}</bdi></div></CardContent></Card><label className="flex gap-2 items-center"><Checkbox disabled={blocked} checked={confirmed} onCheckedChange={nextChecked=>setConfirmed((nextChecked===true))}/>راجعت البيانات وأكدت الطلب مع العميل.</label><Button disabled={blocked||!confirmed||!canPay} onClick={start}>إنشاء الطلب وحجز المخزون</Button></>}</Card></div></>}
 </div>
}
