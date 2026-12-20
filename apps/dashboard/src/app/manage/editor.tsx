'use client'
import {useState,useTransition} from 'react'
import Link from 'next/link'
import {ArrowRight,Plus,Trash2} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {Textarea} from '@/components/ui/textarea'
import {NativeSelect} from '@/components/ui/native-select'
import {MediaField} from '@/components/media-field'
import {buildOptions,blankAxes,optionName} from '@/lib/product-option-builder'
import type {EditorData,Variant} from './model'
import {saveItem} from './actions'

type Row={key:string;v:Partial<Variant>}
const attrs=['color_ar','size_ar','capacity_ar','material_ar'] as const
const titles=['اللون','المقاس','السعة','الخامة']
const panel='grid gap-4 rounded-xl border bg-card p-4 sm:p-6'
const grid='grid gap-3 sm:grid-cols-2'
export function Editor({product:p,variants,prices,regions,categories,suppliers,token,listing,canPublish}:EditorData){
 const [rows,setRows]=useState<Row[]>(()=>variants.length?variants.map(v=>({key:v.id,v})):[{key:'simple',v:{}}])
 const [error,setError]=useState(''),[pending,start]=useTransition()
 const [axes,setAxes]=useState(blankAxes)
 const [qty,setQty]=useState<Record<string,string>>({})
 const [amounts,setAmounts]=useState<Record<string,string>>({})
 const amount=(key:string,value:string)=>setAmounts(a=>({...a,[key]:value}))
 const [confirm,setConfirm]=useState(false)
 const mediaOnly=listing&&!!p
 const receiving=rows.some(r=>Number(qty[r.key])>0)
 function generate(){
  const built=buildOptions(axes)
  if(built.error||!built.rows.length){setError(built.error||'أدخل القيم أولًا.');return}
  if(!confirm){setConfirm(true);return}
  setRows(built.rows.map(v=>({key:crypto.randomUUID(),v:{...v,name_ar:optionName(v)}})))
  setError('');setConfirm(false)
 }
 return <form onSubmit={e=>{
  e.preventDefault()
  const f=new FormData(e.currentTarget)
  f.set('intent',(e.nativeEvent as SubmitEvent).submitter?.getAttribute('value')||'save')
  setError('')
  start(async()=>{const result=await saveItem(f);if(result)setError(result)})
 }}>
 <Link className="flex items-center gap-2 text-sm" href="/manage"><ArrowRight size={16}/>المخزون</Link>
 <h1 className="!text-2xl font-bold">{listing?'عرض المنتج في التطبيق':p?'تعديل الصنف':'إضافة صنف'}</h1>
 <input type="hidden" name="token" value={token}/><input type="hidden" name="before" value={JSON.stringify(p)}/>
 {regions.map(r=><input key={r.id} type="hidden" name="region" value={r.id}/>)}
 {mediaOnly&&<section className={panel}><h2>{p.name_ar}</h2><p>{p.description}</p>
  {p.specifications.map(spec=><span key={spec}>{spec}</span>)}
  <Link className="text-primary" href={'/manage?edit='+p.id}>تعديل بيانات المخزون</Link>
 </section>}
 <section className={mediaOnly?'hidden':panel}>
 <div className={grid}><label>اسم الصنف<Input name="name" required={!mediaOnly} maxLength={180} defaultValue={p?.name_ar}/></label>
 <label>التصنيف<NativeSelect name="category" required={!mediaOnly} defaultValue={p?.category_id||''}><option value="" disabled>اختر التصنيف</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name_ar}</option>)}</NativeSelect></label></div>
 <label>الوصف<Textarea name="description" maxLength={4000} defaultValue={p?.description}/></label>
 <details open={!!p?.specifications.length}><summary className="cursor-pointer font-bold">العلامة والمواصفات</summary>
 <div className="mt-3 grid gap-3"><label>العلامة التجارية<Input name="brand" maxLength={100} defaultValue={p?.brand_name||''}/></label>
 <label>المواصفات، كل سطر باسم وقيمة<Textarea name="specs" defaultValue={p?.specifications.join('\n')} placeholder={'المادة: قطن\nبلد المنشأ: اليمن'}/></label></div></details>
 </section>
 {p&&<details open={listing} className={panel}><summary className="mb-2 cursor-pointer font-bold">صور المنتج</summary><MediaField folder="products" multiple primaryInitial={p.image_url||''} initial={p.gallery_urls.join('\n')} name="gallery" label="الصورة الرئيسية والمعرض"/></details>}
 {!p&&<details className={panel}><summary className="cursor-pointer font-bold">توليد خيارات متعددة</summary>
 <p className="my-2 text-sm">افصل القيم بفاصلة، مثل أسود، أبيض.</p>
 <div className={grid}>{attrs.map((k,j)=><label key={k}>{titles[j]}<Input value={axes[k]} onChange={e=>{setAxes({...axes,[k]:e.target.value});setConfirm(false)}}/></label>)}</div>
 <Button type="button" className="mt-3" variant="outline" onClick={generate}>{confirm?'تأكيد استبدال صفوف الخيارات ومدخلاتها':'توليد التركيبات'}</Button></details>}
 {rows.map(({v,key},i)=>{
  const prev=prices.filter(r=>r.variant_id===v.id)
  const prefix=i+'_'
  const cost=amounts[key+'cost'],base=amounts[key+'base']
  const profit=cost&&base&&/^\d{1,12}(\.\d{1,4})?$/.test(cost)&&/^\d{1,12}$/.test(base)?(BigInt(base)*BigInt(10000)-BigInt(cost.split('.')[0]!+(cost.split('.')[1]||'').padEnd(4,'0'))):null
  return <section key={key} className={panel}>
   <input type="hidden" name="row" value={i}/><input type="hidden" name={prefix+'old'} value={JSON.stringify(v.id?v:null)}/><input type="hidden" name={prefix+'previous'} value={JSON.stringify(prev)}/>
   {mediaOnly&&<><strong>{v.name_ar}</strong><MediaField folder="products" label={'صورة '+v.name_ar} name={prefix+'image'} initial={v.image_url||''}/></>}
   <div className={mediaOnly?'hidden':'grid gap-4'}>
   <div className="flex items-center justify-between gap-2"><strong>{v.name_ar||'الخيار '+(i+1)}</strong>
   {v.id?<label className="!flex items-center text-sm"><input data-slot="check" type="checkbox" name={prefix+'enabled'} defaultChecked={v.active}/>متاح للعرض</label>:<input type="hidden" name={prefix+'enabled'} value="on"/>}
   {!v.id&&rows.length>1&&<Button type="button" variant="ghost" aria-label="إزالة الخيار" onClick={()=>setRows(rows.filter(r=>r.key!==key))}><Trash2/></Button>}</div>
   <details open={rows.length>1&&!v.name_ar}><summary className="cursor-pointer text-sm">اسم الخيار ومواصفاته والباركود</summary>
   <div className={grid+' mt-3'}><label>اسم الخيار<Input name={prefix+'label'} defaultValue={v.name_ar} maxLength={120}/></label>
   <label>باركود المصنع<Input dir="ltr" name={prefix+'barcode'} defaultValue={v.barcode||''} maxLength={64}/></label>
   {attrs.map((k,j)=><label key={k}>{titles[j]}<Input maxLength={80} name={prefix+k.split('_')[0]} defaultValue={v[k]||''}/></label>)}</div></details>
   {v.id&&!mediaOnly&&<details open={listing}><summary className="cursor-pointer text-sm">صورة هذا الخيار</summary><MediaField folder="products" label={v.name_ar||'الصورة'} name={prefix+'image'} initial={v.image_url||''}/></details>}
   <div className={grid}><label>{v.id?'كمية واردة إضافية':'كمية الشراء'}<Input name={prefix+'qty'} type="number" min="0" max="1000000" placeholder="0" value={qty[key]||''} onChange={e=>setQty({...qty,[key]:e.target.value})}/></label>
   <label>تكلفة الوحدة (ر.ي)<Input name={prefix+'cost'} onChange={e=>amount(key+'cost',e.target.value)} type="number" step="0.0001" min="0.0001" required={Number(qty[key])>0}/></label></div>
   {Number(qty[key])>0&&<details><summary className="cursor-pointer text-sm">الدفعة والصلاحية</summary><div className={grid}><label>رقم الدفعة<Input name={prefix+'lot'} placeholder="تلقائي"/></label><label>تاريخ الانتهاء<Input type="date" name={prefix+'expiry'}/></label></div></details>}
   {!prev.length&&<label>سعر البيع لكل المناطق (ر.ي)<Input name={prefix+'base'} onChange={e=>amount(key+'base',e.target.value)} inputMode="numeric" placeholder="أو حدّد الأسعار حسب المنطقة"/></label>}
   {profit!==null&&<p className="text-sm">ربح الوحدة بالسعر الأساسي قبل المصروفات {Number(profit)/10000} ر.ي</p>}
   {!v.id&&<label>تنبيه عند بقاء (اختياري)<Input type="number" min="0" max="1000000000" name={prefix+'threshold'}/></label>}
   <details open={!!prev.length&&!listing}><summary className="cursor-pointer text-sm">أسعار المناطق بالريال اليمني</summary>
   <div className={grid+' mt-2'}>{regions.map(r=>{
    const price=prev.find(x=>x.region_id===r.id)
    return <label key={r.id}>{r.name_ar}{price&&!price.active?' (متوقف)':''}<Input name={prefix+r.id} inputMode="numeric" defaultValue={price?.price_yer} placeholder={prev.length?'غير محدد':'السعر الأساسي'}/></label>
   })}</div></details>
   </div>
  </section>
 })}
 {!mediaOnly&&rows.length<50&&<Button type="button" variant="outline" onClick={()=>setRows([...rows,{v:{},key:crypto.randomUUID()}])}><Plus/>إضافة خيار</Button>}
 {receiving&&<section className={panel}><strong>تسجيل شراء بالأجل</strong><p className="text-sm">تُضاف تكلفة الكميات الواردة إلى مستحقات المورد عند الحفظ.</p><label>المورد<NativeSelect name="supplier" required defaultValue=""><option value="" disabled>اختر المورد</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name_ar}</option>)}</NativeSelect></label><label>مرجع الفاتورة<Input name="ref" placeholder="تلقائي" maxLength={120}/></label></section>}
 {p&&!mediaOnly&&<Link className="text-primary" href={'/manage?edit='+p.id+'&listing=1'}>صور المنتج والنشر</Link>}
 <div className="sticky bottom-0 z-10 grid gap-2 border-t bg-background py-3">
 {error&&<p role="alert" className="text-destructive">{error}</p>}
 <div className="flex flex-wrap gap-2"><Button type="submit" value="save" disabled={pending}>{pending?'جارٍ الحفظ…':p?'حفظ التعديلات':'حفظ في المخزون'}</Button>
 {!p&&<Button type="submit" disabled={pending} value="list" variant="outline">حفظ وإضافة الصور</Button>}
 {mediaOnly&&!p.active&&canPublish&&<Button type="submit" disabled={pending} value="publish" variant="outline">حفظ ونشر</Button>}
 </div></div>
 </form>
}
