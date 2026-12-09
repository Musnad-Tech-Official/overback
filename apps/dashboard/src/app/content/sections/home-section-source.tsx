'use client';
import {useState} from 'react';
import type {HomeProductSection} from '@overback/api';
import {Select} from '../../../components/ui/select';
import {Input} from '../../../components/ui/input';
import {Button} from '../../../components/ui/button';
type Choice={id:string;name_ar:string;active:boolean};
export function HomeSectionSource({row,categories,products}:{row?:HomeProductSection;categories:Choice[];products:Choice[]}){
 const [source,setSource]=useState(row?.source_kind??'category'),[query,setQuery]=useState(''),[selected,setSelected]=useState<string[]>(row?.product_ids??[]);
 const choices=products.filter(p=>p.active&&!selected.includes(p.id)&&p.name_ar.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).slice(0,30);
 return <div className="grid gap-3">
 <label>مصدر المنتجات<Select name="source_kind" value={source} onChange={e=>setSource(e.target.value as typeof source)}><option value="category">حسب التصنيف</option><option value="manual">اختيار يدوي</option><option value="new">وصل حديثاً</option><option value="bestsellers">الأكثر مبيعاً</option><option value="discounts">انخفاضات الأسعار الحقيقية</option></Select></label>
 {source==='category'&&<label>التصنيف<Select name="category" aria-label="التصنيف" required defaultValue={row?.category_id??''}><option value="">اختر التصنيف</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name_ar}{!c.active?' (غير نشط)':''}</option>)}</Select></label>}
 {source==='manual'&&<fieldset className="grid gap-2"><legend className="font-medium">المنتجات المختارة ({selected.length}/12)</legend>{selected.map(id=><div key={id} className="flex items-center justify-between gap-2"><input type="hidden" name="product_ids" value={id}/><span>{products.find(p=>p.id===id)?.name_ar??'منتج محفوظ غير متاح في القائمة'}</span><Button type="button" variant="outline" onClick={()=>setSelected(old=>old.filter(v=>v!==id))}>إزالة</Button></div>)}<Input aria-label="البحث عن منتجات القسم" placeholder="ابحث بالاسم لإضافة منتج" value={query} onChange={e=>setQuery(e.target.value)}/><div className="max-h-64 overflow-auto grid gap-1">{choices.map(p=><Button key={p.id} type="button" variant="outline" disabled={selected.length>=12} onClick={()=>setSelected(old=>old.length>=12?old:[...old,p.id])}>{p.name_ar}</Button>)}</div>{!choices.length&&<p className="text-sm">لا توجد نتائج مطابقة.</p>}</fieldset>}
 {(source==='bestsellers'||source==='discounts')&&<p className="text-sm">لا يعرض القسم نتائج إلا عند تفعيل مصادر الإحصاءات الفعلية ووجود بيانات مؤهلة. انخفاضات الأسعار بالريال اليمني فقط.</p>}
 <label>عنوان فرعي اختياري<Input name="subtitle" maxLength={140} defaultValue={row?.subtitle??''}/></label>
 <label>طريقة العرض<Select name="layout" defaultValue={row?.layout??'grid'}><option value="grid">شبكة منتجات</option><option value="rail">رف أفقي قابل للتمرير</option></Select></label>
 <label>عدد المنتجات<Select name="item_limit" defaultValue={String(row?.item_limit??6)}>{[1,2,3,4,5,6].map(n=><option key={n} value={n}>{n}</option>)}</Select></label>
 </div>;
}
