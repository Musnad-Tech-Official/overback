import Link from 'next/link'
import {Boxes,Plus,Search,Store} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {LoadEditor} from './load-editor'
import {Scan,PrintLabel} from './tools'
import {Code} from './code'
import {SubmitButton} from '@/components/ui/submit-button'
import {loadInventoryAvailability} from '@/lib/inventory-availability'
import {receiptNamePattern} from '@/lib/inventory-admin'
import {manager} from './access'
import {visibility} from './actions'

const messages:Record<string,string>={
 saved:'تم حفظ الصنف.',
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
 const shell='mx-auto max-w-4xl px-4 py-6 sm:px-8 sm:py-12'
 if(p.new==='1'||p.edit)return <div className={shell}><LoadEditor db={db} id={p.edit} listing={p.listing==='1'}/></div>
 if(p.label&&/^[0-9a-f-]{36}$/.test(p.label)){
  const row=await db.from('catalog_variants').select('sku,name_ar,catalog_products(name_ar)').eq('id',p.label).maybeSingle()
  const v=row.data
  const product=Array.isArray(v?.catalog_products)?v.catalog_products[0]:v?.catalog_products
  return <div className={shell}><div className="mb-6 flex items-center justify-between print:hidden"><Link href="/manage">العودة للمخزون</Link>{v&&<PrintLabel/>}</div>
   {v?<div className="mx-auto grid w-60 justify-items-center break-all bg-white p-2 text-center text-black"><b>{product?.name_ar}</b>{v.name_ar}<Code sku={v.sku}/><small>{v.sku}</small></div>:<p>تعذر تحميل الملصق.</p>}</div>
 }
 let query=db.from('catalog_products').select('id,name_ar,description,active').is('archived_at',null)
 if(store) query=query.eq('active',true)
 if(q){
  const exact=/^[a-zA-Z0-9_-]{1,64}$/.test(q)?await db.from('catalog_variants').select('product_id').or('sku.eq.'+q+',barcode.eq.'+q).limit(2):null
  if(exact?.error)return <p>تعذر البحث بالرمز.</p>
  query=exact?.data?.length?query.in('id',exact.data.map(v=>v.product_id)):query.ilike('name_ar',receiptNamePattern(q.replaceAll('*','')))
 }
 const start=(page-1)*15
 const result=await query.order('created_at',{ascending:false}).order('id').range(start,start+15)
 const items=(result.data??[]).slice(0,15)
 const variants=items.length?await db.from('catalog_variants').select('id,product_id,name_ar,sku').in('product_id',items.map(x=>x.id)).limit(751):{data:[],error:null}
 const rows=variants.data??[]
 const overflow=rows.length>750
 const stock=new Map<string,{available:string;physical:string;reserved:string}>()
 let unavailable=overflow||!!variants.error
 if(!unavailable){
  try{
   const balances=rows.length?await db.from('inventory_balances').select('variant_id').in('variant_id',rows.map(v=>v.id)):{data:[],error:null}
   if(balances.error)throw balances.error
   const ids=balances.data.map(x=>x.variant_id as string)
   for(let i=0;i<ids.length;i+=50){
    const batch=await loadInventoryAvailability(db,ids.slice(i,i+50))
    batch.forEach((v,id)=>stock.set(id,v))
   }
  }catch{unavailable=true}
 }
 return <div className={shell}>
  <div className="mb-8 flex items-center justify-between">
   <Link href="/" className="text-xl font-bold">أوفر باك</Link>
   <Button asChild><Link href={store?'/manage?pick=1':'/manage?new=1'}><Plus/>{store?'اختيار من المخزون':'إضافة صنف'}</Link></Button>
  </div>
  <nav className="mb-5 flex gap-6 border-b">{[false,true].map(s=><Link key={String(s)} href={s?'/manage?view=store':'/manage'} aria-current={s===store?'page':undefined} className={'flex gap-2 pb-3 '+(s===store?'border-b-2 border-primary font-bold text-primary':'text-muted-foreground')}>{s?<Store size={19}/>:<Boxes size={19}/>}{s?'المعروض في المتجر':'المخزون'}</Link>)}</nav>
  {p.pick&&<p>اختر صنفًا من المخزون لإضافة صوره ونشره.</p>}
  <form action="/manage" className="!flex !gap-2"><input type="hidden" name="view" value={store?'store':'stock'}/><Input key={q} name="q" defaultValue={q} placeholder="اسم الصنف أو الرمز" aria-label="اسم الصنف أو الرمز" maxLength={100}/><Button variant="outline" aria-label="بحث"><Search/></Button><Scan/></form>
  {p.status&&Object.hasOwn(messages,p.status)&&<p role="status" className="mt-4">{messages[p.status]}</p>}
  {result.error?<p role="alert">تعذر تحميل المخزون.</p>:!items.length?<p className="py-8">لا توجد أصناف في هذه القائمة.</p>:null}
  {unavailable&&<p role="alert">تعذر عرض الكميات. جرّب البحث باسم صنف محدد.</p>}
  <div className="mt-4 divide-y">{items.map(item=>{
   const options=rows.filter(v=>v.product_id===item.id)
   return <details key={item.id} open={p.focus===item.id} className="py-4">
    <summary className="cursor-pointer"><span className="float-left text-sm text-muted-foreground">{item.active?'منشور':'غير معروض'}</span><strong className="break-words">{item.name_ar}</strong></summary>
    <p className="my-3 break-words">{item.description}</p>
    {!overflow&&!variants.error&&options.map(v=>{
     const balance=stock.get(v.id)
     return <div key={v.id} className="flex flex-wrap items-center justify-between gap-3 border-b py-3">
      <div className="min-w-0 flex-1"><strong className="break-words">{v.name_ar}</strong>
       <small dir="ltr" className="block break-all text-right text-muted-foreground">{v.sku}</small>
       <p className="text-sm">{unavailable?'الكميات غير متاحة':('الموجود '+(balance?.physical??0)+' · المحجوز '+(balance?.reserved??0)+' · المتاح للمتجر '+(balance?.available??0))}</p>
      </div><Link className="text-center text-xs text-primary" href={'/manage?label='+v.id}><Code sku={v.sku}/>طباعة الملصق</Link>
     </div>
    })}
    <div className="mt-4 flex flex-wrap gap-2">
     <Button asChild variant="outline"><Link href={'/manage?edit='+item.id}>تعديل وتوريد</Link></Button>
     <Button asChild><Link href={'/manage?edit='+item.id+'&listing=1'}>{item.active?'تحرير العرض':'الصور والنشر'}</Link></Button>
    </div>
    {item.active&&process.env.OVERBACK_PRODUCT_LIFECYCLE_ENABLED==='true'&&<details className="mt-3"><summary className="cursor-pointer text-primary">{item.active?'إيقاف العرض':'نشر في المتجر'}</summary>
     <form action={visibility} className="mt-3"><input type="hidden" name="id" value={item.id}/><input type="hidden" name="action" value={item.active?'unpublish':'publish'}/><SubmitButton>{item.active?'تأكيد الإيقاف':'تأكيد النشر'}</SubmitButton></form></details>}
   </details>
  })}</div>
  <div className="mt-6 flex justify-between">{page>1&&<Link href={url(page-1)}>السابق</Link>}{(result.data?.length??0)>15&&<Link href={url(page+1)}>التالي</Link>}</div>
 </div>
}
