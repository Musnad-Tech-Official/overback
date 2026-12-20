import Link from 'next/link'
import {ArrowRight,Boxes,Plus,Search,Store} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {NativeSelect} from '@/components/ui/native-select'
import {Textarea} from '@/components/ui/textarea'
import {SubmitButton} from '@/components/ui/submit-button'
import {loadInventoryAvailability} from '@/lib/inventory-availability'
import {receiptNamePattern} from '@/lib/inventory-admin'
import {manager} from './access'
import {draft,visibility} from './actions'

const messages:Record<string,string>={
 saved:'حُفظ الصنف في المخزون كمسودة دون رصيد افتتاحي.',
 invalid:'راجع الحقول وتأكد من عدم تكرار الخيارات.',
 failed:'تعذر تأكيد العملية. راجع القائمة قبل إعادة المحاولة.',
 incomplete:'الصنف غير جاهز للنشر. تحقق من التصنيف وتفعيل الخيارات والأسعار.',
 publish:'نُشر المنتج.',unpublish:'توقف عرض المنتج في المتجر.'
}
type Params=Record<string,string|undefined>
export default async function Manage({searchParams}:{searchParams:Promise<Params>}){
 const db=await manager()
 const p=await searchParams
 const store=p.view==='store'
 const q=(p.q||'').trim().slice(0,100)
 const page=/^[1-9]\d{0,4}$/.test(p.page||'')?Number(p.page):1
 const url=(n:number)=>'/manage?'+new URLSearchParams({view:store?'store':'stock',q,page:String(n)})
 const back=<Link className="flex items-center gap-2 text-sm" href="/manage"><ArrowRight size={16}/>المخزون</Link>
 const shell='mx-auto max-w-4xl px-4 py-6 sm:px-8 sm:py-12'
 if(p.new==='1'){
  const {data,error}=await db.from('catalog_categories').select('id,name_ar').eq('active',true).order('name_ar')
  return <div className={shell}>{back}<h1 className="my-6 font-bold">إضافة صنف</h1>
   {error||!data?.length?<p>{error?'تعذر تحميل التصنيفات.':'لا يوجد تصنيف نشط.'}</p>:
    <form action={draft} className="max-w-xl">
     {p.status==='invalid'&&<p role="alert">{messages.invalid}</p>}
     <input type="hidden" name="token" value={crypto.randomUUID()}/>
     <label>اسم الصنف<Input name="name" maxLength={180} required/></label>
     <label>التصنيف<NativeSelect name="category" required defaultValue=""><option value="" disabled>اختر التصنيف</option>{data.map(c=><option key={c.id} value={c.id}>{c.name_ar}</option>)}</NativeSelect></label>
     <label>الوصف<Textarea name="description" maxLength={4000}/></label>
     <details><summary className="cursor-pointer py-2">خيارات الصنف</summary>
      <label>اكتب كل خيار في سطر مستقل، حتى 20 خيارًا<Textarea name="options" placeholder={'أسود، كبير\nأبيض، متوسط'}/></label>
     </details>
     <div className="sticky bottom-0 flex gap-3 border-t bg-background py-4"><SubmitButton>حفظ كمسودة</SubmitButton><Button asChild variant="outline"><Link href="/manage">إلغاء</Link></Button></div>
    </form>}
  </div>
 }
 let query=db.from('catalog_products').select('id,name_ar,description,active').is('archived_at',null)
 if(store) query=query.eq('active',true)
 if(q) query=query.ilike('name_ar',receiptNamePattern(q.replaceAll('*','')))
 const start=(page-1)*15
 const result=await query.order('created_at',{ascending:false}).order('id').range(start,start+15)
 const items=(result.data??[]).slice(0,15)
 const variants=items.length?await db.from('catalog_variants').select('id,product_id,name_ar,sku').in('product_id',items.map(x=>x.id)).limit(751):{data:[],error:null}
 const rows=variants.data??[]
 const overflow=rows.length>750
 const stock=new Map<string,string>()
 let unavailable=overflow||!!variants.error
 if(!unavailable){
  try{
   for(let i=0;i<rows.length;i+=50){
    const batch=await loadInventoryAvailability(db,rows.slice(i,i+50).map(v=>v.id))
    batch.forEach((v,id)=>stock.set(id,v.available))
   }
  }catch{unavailable=true}
 }
 return <div className={shell}>
  <div className="mb-8 flex items-center justify-between">
   <strong className="text-xl">أوفر باك</strong>
   <Button asChild><Link href="/manage?new=1"><Plus/>إضافة صنف</Link></Button>
  </div>
  <nav className="mb-5 flex gap-6 border-b">{[false,true].map(s=><Link key={String(s)} href={s?'/manage?view=store':'/manage'} aria-current={s===store?'page':undefined} className={'flex gap-2 pb-3 '+(s===store?'border-b-2 border-primary font-bold text-primary':'text-muted-foreground')}>{s?<Store size={19}/>:<Boxes size={19}/>}{s?'المعروض في المتجر':'المخزون'}</Link>)}</nav>
  <form action="/manage" className="!flex !gap-2"><input type="hidden" name="view" value={store?'store':'stock'}/><Input key={q} name="q" defaultValue={q} placeholder="ابحث باسم الصنف" aria-label="اسم الصنف" maxLength={100}/><Button variant="outline" aria-label="بحث"><Search/></Button></form>
  {p.status&&Object.hasOwn(messages,p.status)&&<p role="status" className="mt-4">{messages[p.status]}</p>}
  {result.error?<p role="alert">تعذر تحميل المخزون.</p>:!items.length?<p className="py-8">لا توجد أصناف في هذه القائمة.</p>:null}
  {unavailable&&<p role="alert">تعذر عرض الكميات. جرّب البحث باسم صنف محدد.</p>}
  <div className="mt-4 divide-y">{items.map(item=>{
   const options=rows.filter(v=>v.product_id===item.id)
   return <details key={item.id} className="py-4">
    <summary className="cursor-pointer"><span className="float-left text-sm text-muted-foreground">{item.active?'منشور':'غير معروض'}</span><strong className="break-words">{item.name_ar}</strong></summary>
    <p className="my-3 break-words">{item.description}</p>
    {!overflow&&!variants.error&&options.map(v=><div key={v.id} className="flex justify-between gap-2 py-2"><span className="min-w-0 break-words">{v.name_ar}<small className="block break-all text-muted-foreground">{v.sku}</small></span><span className="shrink-0">المتاح {unavailable?'—':stock.get(v.id)??'—'}</span></div>)}
    {process.env.OVERBACK_PRODUCT_LIFECYCLE_ENABLED==='true'&&<details className="mt-3"><summary className="cursor-pointer text-primary">{item.active?'إيقاف العرض':'نشر في المتجر'}</summary>
     <form action={visibility} className="mt-3"><input type="hidden" name="id" value={item.id}/><input type="hidden" name="action" value={item.active?'unpublish':'publish'}/><SubmitButton>{item.active?'تأكيد الإيقاف':'تأكيد النشر'}</SubmitButton></form></details>}
   </details>
  })}</div>
  <div className="mt-6 flex justify-between">{page>1&&<Link href={url(page-1)}>السابق</Link>}{(result.data?.length??0)>15&&<Link href={url(page+1)}>التالي</Link>}</div>
 </div>
}
