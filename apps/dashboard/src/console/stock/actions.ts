'use server'
import {redirect} from 'next/navigation'
import {revalidatePath} from 'next/cache'
import {validId} from '@/lib/catalog-admin'
import {requireManager} from '../access'

import {catalogImageUrlSchema,productGallerySchema,productSpecsSchema,wholeYER,receiptFormSchema} from '@overback/validation'
import type {Product,Variant,Price} from './model'

export async function saveItem(form:FormData):Promise<string>{
 const {db}=await requireManager()
 const field=(key:string)=>String(form.get(key)??'').trim()
 const list=(key:string)=>field(key).split(/\r?\n/).map(v=>v.trim()).filter(Boolean)
 const token=field('token'),name=field('name'),category=field('category'),supplier=field('supplier'),description=field('description')
 const brand=field('brand')||null, specs=productSpecsSchema.safeParse(list('specs')),gallery=productGallerySchema.safeParse(list('gallery'))
 const image=field('image_url')||null, intent=field('intent'), publish=intent==='publish'
 if(!['save','list','media','publish'].includes(intent))return 'عملية غير صالحة.'
 if(!validId(token)||!validId(category)||!name||name.length>180||description.length>4000||(brand&&brand.length>100))return 'راجع الاسم والتصنيف والوصف والعلامة التجارية.'
 if(!specs.success)return 'اكتب كل مواصفة في سطر على شكل «المادة: قطن».'
 if(!gallery.success||(image&&!catalogImageUrlSchema.safeParse(image).success))return 'راجع الصور وتأكد من عدم تكرارها.'
 if(publish&&(!image||process.env.OVERBACK_PRODUCT_LIFECYCLE_ENABLED!=='true'))return 'يتطلب النشر صورة رئيسية وتفعيل النشر.'
 let pid=''
 try{
  const before=JSON.parse(field('before')) as Product|null
  const id=before?.id??null
  if((!id&&(publish||intent==='media'))||(id&&!validId(id)))return 'الصنف غير صالح.'
  const indexes=form.getAll('row').map(String)
  const regions=form.getAll('region').map(String)
  if(!indexes.length||indexes.length>50||new Set(indexes).size!==indexes.length||!regions.every(validId))return 'راجع الخيارات والمناطق.'
  const options=[],labels=new Set<string>()
  let cells=0
  for(const i of indexes){
   const get=(k:string)=>field(i+'_'+k)
   const old=JSON.parse(get('old')) as Variant|null
   const previous=JSON.parse(get('previous')) as Price[]
   const img=get('image')||null,barcode=get('barcode')||null
   const color=get('color')||null,size=get('size')||null,capacity=get('capacity')||null,material=get('material')||null
   const label=get('label')||[color,size,capacity,material].filter(Boolean).join(' / ')||(indexes.length===1?'قياسي':'')
   if(!label||label.length>120||labels.has(label)||[color,size,capacity,material].some(x=>x&&x.length>80))return 'أدخل أسماء مختلفة للخيارات وتحقق من أطوالها.'
   labels.add(label)
   if((barcode&&!/^[a-zA-Z0-9_-]{1,64}$/.test(barcode))||(img&&!catalogImageUrlSchema.safeParse(img).success))return 'راجع الباركود وصورة الخيار.'
   const prices=[]
   for(const region_id of regions){
    const prev=previous.find(p=>p.region_id===region_id)
    const price=get(region_id)||get('base')
    if(!price&&!prev)continue
    if(!wholeYER.safeParse(price).success)return 'أدخل سعر بيع صحيحًا بالريال لكل منطقة محددة.'
    if(prev&&String(prev.price_yer)===price)continue
    prices.push({region_id,price,expected:prev?String(prev.price_yer):null,expected_active:prev?.active??null})
    cells++
   }
   const quantity=get('qty')||'0',cost=get('cost'),expiry=get('expiry'),lot=get('lot')
   if(quantity!=='0'){
    if(!validId(supplier))return 'اختر المورد لتسجيل الكمية المشتراة.'
    if(!receiptFormSchema.safeParse({request_id:token,supplier_id:supplier,supplier_reference:field('ref')||token,lines:[{variant_id:old?.id||token,quantity,unit_cost_yer:cost,expires_on:expiry,lot_code:lot||token}]}).success)return 'تحقق من الكمية والتكلفة وتاريخ الصلاحية ومرجع الشراء.'
   }else if(cost||expiry||lot)return 'أدخل الكمية المشتراة مع بيانات التوريد.'
   const threshold=get('threshold')||null
   if(threshold&&!/^\d{1,10}$/.test(threshold))return 'راجع حد التنبيه.'
   options.push({threshold,id:old?.id??null,before:old,name:label,color,size,capacity,material,image:img,barcode,active:get('enabled')==='on',prices,quantity,cost,lot:lot||null,expiry:expiry||null})
  }
  if(cells>200)return 'عدّل حتى 200 سعر في المرة الواحدة.'
  if((publish||before?.active)&&!options.some(o=>o.active))return 'فعّل خيارًا واحدًا على الأقل أو أوقف العرض أولًا.'
  const {data,error}=await db.rpc('overback_manage_item',{p_request:token,p_item:{id,before,name,category,description,brand,specs:specs.data,image,gallery:gallery.data,options,supplier:supplier||null,reference:field('ref')||null,publish}})
  if(error?.code==='40001')return 'تغيّرت البيانات. حدّث الصفحة قبل الحفظ.'
  if(error?.code==='23505')return 'الباركود أو مرجع التوريد مستخدم. تحقق أيضًا من حفظ العملية سابقًا.'
  if(error?.message==='product_not_ready')return 'تحقق من تفعيل التصنيف والخيار وتوفر سعر لمنطقة نشطة.'
  if(error?.message==='supplier_finance_account_required')return 'هذا المورد غير مهيأ لاستقبال التوريدات.'
  if(error||typeof data!=='string'||!validId(data))return 'تعذر تأكيد الحفظ. تحقق من المخزون قبل إعادة المحاولة.'
  pid=data
 }catch{return 'تعذر تأكيد العملية. راجع اتصالك والمخزون.'}
 revalidatePath('/admin', 'layout')
 const page = intent==='list'||intent==='media'||publish ? '/admin/products/' : '/admin/inventory/'
 redirect(page+pid+'?status='+(publish?'published':'saved'))
}
export async function visibility(form:FormData){
  const {db}=await requireManager()
  const id=String(form.get('id')),action=String(form.get('action'))
  if(!validId(id)||!['publish','unpublish'].includes(action)||process.env.OVERBACK_PRODUCT_LIFECYCLE_ENABLED!=='true') redirect('/admin/products?status=invalid')
  const {data,error}=await db.rpc('overback_product_lifecycle',{p_id:id,p_action:action,p_expected_active:action==='unpublish',p_expected_archive:null})
  revalidatePath('/admin', 'layout')
  const status=error?.message==='product_not_ready'?'incomplete':error||data!==action+'ed'?'failed':action
  redirect('/admin/products?status='+status)
}
