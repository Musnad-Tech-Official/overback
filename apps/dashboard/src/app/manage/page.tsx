import Link from 'next/link'
import {Card} from '@/components/ui/card'
import {Desk,Header} from '../desk'
import style from '../desk.module.css'
import {Boxes,Plus,Search,ChevronLeft} from 'lucide-react'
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
 const raw=await searchParams
 const p:Params=Object.fromEntries(Object.entries(raw).filter(([,v])=>typeof v==='string'))
 const pick=p.pick==='1'
 const active=p.view==='store'||pick||p.listing==='1'?'products':'stock'
 return <Desk active={active}><Inventory db={db} p={p} pick={pick}/></Desk>
}
async function Inventory({db,p,pick}:{db:Awaited<ReturnType<typeof manager>>,p:Params,pick:boolean}){
 const store=!pick&&p.view==='store'
 const q=(p.q||'').trim().slice(0,100)
 const page=/^[1-9]\d{0,4}$/.test(p.page||'')?Number(p.page):1
 const url=(n:number)=>'/manage?'+new URLSearchParams({view:store?'store':'stock',...(pick?{pick:'1'}:{}),q,page:String(n)})
 const shell='mx-auto max-w-4xl px-4 py-6 sm:px-8 sm:py-12'
 if(p.new==='1'||p.edit)return <div className={style.editor}><LoadEditor db={db} id={p.edit} listing={p.listing==='1'}/></div>
 if(p.label&&/^[0-9a-f-]{36}$/.test(p.label)){
  const row=await db.from('catalog_variants').select('sku,name_ar,catalog_products(name_ar)').eq('id',p.label).maybeSingle()
  const v=row.data
  const product=Array.isArray(v?.catalog_products)?v.catalog_products[0]:v?.catalog_products
  return <div className={shell}><div className="mb-6 flex items-center justify-between print:hidden"><Link href="/manage">العودة للمخزون</Link>{v&&<PrintLabel/>}</div>
   {v?<div className="mx-auto grid w-60 justify-items-center break-all bg-white p-2 text-center text-black"><b>{product?.name_ar}</b>{v.name_ar}<Code sku={v.sku}/><small>{v.sku}</small></div>:<p>تعذر تحميل الملصق.</p>}</div>
 }
 let query=db.from('catalog_products').select('id,name_ar,description,active').is('archived_at',null)
 if(store||pick) query=query.eq('active',store)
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
   const batches=await Promise.all(Array.from({length:Math.ceil(rows.length/75)},(_,i)=>
    db.from('inventory_balances').select('variant_id').in('variant_id',rows.slice(i*75,i*75+75).map(v=>v.id))))
   const balances={error:batches.some(b=>b.error),data:batches.flatMap(b=>b.data??[])}
   if(balances.error)throw balances.error
   const ids=balances.data.map(x=>x.variant_id as string)
   for(let i=0;i<ids.length;i+=50){
    const batch=await loadInventoryAvailability(db,ids.slice(i,i+50))
    batch.forEach((v,id)=>stock.set(id,v))
   }
  }catch{unavailable=true}
 }
 return <>
  <Header title={pick?'اختر من المخزون':store?'المنتجات':'المخزون'}>
   <Button asChild><Link href={store?'/manage?pick=1':'/manage?new=1'}><Plus/>{store?'إضافة منتج':'إضافة صنف'}</Link></Button>
  </Header>
  <Card className={style.panel}>
  <form action="/manage" className="!flex !gap-2"><input type="hidden" name="view" value={store?'store':'stock'}/>
   {pick&&<input type="hidden" name="pick" value="1"/>}
   <Input key={q} name="q" defaultValue={q} placeholder="اسم الصنف أو الرمز" aria-label="اسم الصنف أو الرمز" maxLength={100}/>
   <Button variant="outline" aria-label="بحث"><Search/></Button><Scan scope={pick?'pick=1':store?'view=store':'view=stock'}/>
  </form>
  {q&&<Link className="mt-3 text-sm text-primary" href={pick?'/manage?pick=1':store?'/manage?view=store':'/manage'}>مسح البحث</Link>}
  {p.status&&Object.hasOwn(messages,p.status)&&<p role="status" className="mt-4">{messages[p.status]}</p>}
  {result.error?<p role="alert">تعذر تحميل المخزون.</p>:!items.length?<p className="py-8">{q?'لا توجد نتائج مطابقة.':pick?'لا توجد أصناف غير منشورة.':store?'لم تنشر أي منتج بعد.':'أضف أول صنف للمخزون.'}</p>:null}
  {unavailable&&<p role="alert">تعذر عرض الكميات. جرّب البحث باسم صنف محدد.</p>}
  <div className={style.list}>{items.map(item=>{
   const options=rows.filter(v=>v.product_id===item.id)
   const count=options.reduce((n,v)=>n+BigInt(stock.get(v.id)?.[store?'available':'physical']??0),BigInt(0))
   const info=<><i className={style.bubble}><Boxes size={18}/></i><div><strong>{item.name_ar}</strong>
    <span className="block text-sm text-muted-foreground">{!unavailable&&((store?'المتاح ':'الموجود ')+count+' · ')}{unavailable?'تعذّر تحميل الكميات':options.length===1?'خيار واحد':options.length===2?'خياران':options.length+' خيارات'}</span></div>
    {!pick&&<span className={style.chip+(item.active?'':' '+style.muted)}>{item.active?'منشور':'غير منشور'}</span>}<ChevronLeft size={16}/></>
   if(pick)return <Link key={item.id} className={style.row} href={'/manage?edit='+item.id+'&listing=1'}>{info}</Link>
   return <details key={item.id} open={p.focus===item.id} className="open:pb-4">
    <summary className={style.row}>{info}</summary>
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
  <div className="flex justify-between">{page>1&&<Link href={url(page-1)}>السابق</Link>}{(result.data?.length??0)>15&&<Link href={url(page+1)}>التالي</Link>}</div>
 </Card></>
}
