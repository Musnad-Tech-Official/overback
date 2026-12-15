'use client';
import {useEffect,useState} from 'react';
import {searchHomeSectionProducts} from './actions';
import type {HomeProductSection} from '@overback/api';
import {Select} from '../../../components/ui/select';
import {Input} from '../../../components/ui/input';
import {Button} from '../../../components/ui/button';
type Choice={id:string;name_ar:string;active:boolean};
export function HomeSectionSource({row,categories,products}:{row?:HomeProductSection;categories:Choice[];products:Choice[]}){
 const [source,setSource]=useState(row?.source_kind??'category'),[query,setQuery]=useState(''),[selected,setSelected]=useState<string[]>(row?.product_ids??[]);
 const [page,setPage]=useState(0),[attempt,setAttempt]=useState(0),[lookup,setLookup]=useState<{rows:Choice[];more:boolean;key:string}|null>(null),[failed,setFailed]=useState<string|null>(null),[known,setKnown]=useState<Choice[]>(products);
 const key=JSON.stringify([query,page,attempt]);
 useEffect(()=>{
  if(source!=='manual')return;
  let current=true;const timer=setTimeout(()=>{void searchHomeSectionProducts(query,page).then(result=>{if(!current)return;setLookup({...result,key});setFailed(null)}).catch(()=>{if(current)setFailed(key)})},250);
  return()=>{current=false;clearTimeout(timer)};
 },[source,query,page,attempt,key]);
 const result=lookup?.key===key?lookup:null,choices=(result?.rows??[]).filter(p=>!selected.includes(p.id));
 return <div className="grid gap-3">
 <label>مصدر المنتجات<Select name="source_kind" value={source} onChange={e=>setSource(e.target.value as typeof source)}><option value="category">حسب التصنيف</option><option value="manual">اختيار يدوي</option><option value="new">وصل حديثاً</option><option value="bestsellers">الأكثر مبيعاً</option><option value="discounts">انخفاضات الأسعار الحقيقية</option></Select></label>
 {source==='category'&&<label>التصنيف<Select name="category" aria-label="التصنيف" required defaultValue={row?.category_id??''}><option value="">اختر التصنيف</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name_ar}{!c.active?' (غير نشط)':''}</option>)}</Select></label>}
 {source==='manual'&&<fieldset className="grid gap-2"><legend className="font-medium">المنتجات المختارة ({selected.length}/12)</legend>{selected.map(id=><div key={id} className="flex items-center justify-between gap-2"><input type="hidden" name="product_ids" value={id}/><span>{known.find(p=>p.id===id)?.name_ar??'منتج محفوظ غير متاح في القائمة'}</span><Button type="button" variant="outline" onClick={()=>setSelected(old=>old.filter(v=>v!==id))}>إزالة</Button></div>)}<Input aria-label="البحث عن منتجات القسم" placeholder="ابحث بالاسم لإضافة منتج" value={query} maxLength={100} onChange={e=>{setQuery(e.target.value);setPage(0)}}/><div className="max-h-64 overflow-auto grid gap-1">{choices.map(p=><Button key={p.id} type="button" variant="outline" disabled={selected.length>=12} onClick={()=>{setKnown(old=>old.some(x=>x.id===p.id)?old:[...old,p]);setSelected(old=>old.length>=12||old.includes(p.id)?old:[...old,p.id])}}>{p.name_ar}</Button>)}</div>{failed===key?<Button type="button" variant="outline" onClick={()=>setAttempt(v=>v+1)}>تعذر البحث، إعادة المحاولة</Button>:!result?<p role="status" className="text-sm">جارٍ تحميل المنتجات…</p>:!choices.length?<p className="text-sm">لا توجد منتجات أخرى مطابقة في هذه الصفحة.</p>:null}<div className="flex items-center gap-2"><Button type="button" variant="outline" disabled={page===0} onClick={()=>setPage(p=>p-1)}>السابق</Button><span className="text-xs">{page+1}</span><Button type="button" variant="outline" disabled={!result?.more} onClick={()=>setPage(p=>p+1)}>التالي</Button></div></fieldset>}
 {(source==='bestsellers'||source==='discounts')&&<p className="text-sm">لا يعرض القسم نتائج إلا عند تفعيل مصادر الإحصاءات الفعلية ووجود بيانات مؤهلة. انخفاضات الأسعار بالريال اليمني فقط.</p>}
 <label>عنوان فرعي اختياري<Input name="subtitle" maxLength={140} defaultValue={row?.subtitle??''}/></label>
 <label>طريقة العرض<Select name="layout" defaultValue={row?.layout??'grid'}><option value="grid">شبكة منتجات</option><option value="rail">رف أفقي قابل للتمرير</option></Select></label>
 <label>عدد المنتجات<Select name="item_limit" defaultValue={String(row?.item_limit??6)}>{[1,2,3,4,5,6].map(n=><option key={n} value={n}>{n}</option>)}</Select></label>
 </div>;
}
