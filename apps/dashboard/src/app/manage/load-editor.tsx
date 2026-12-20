import {validId} from '@/lib/catalog-admin'
import {manager} from './access'
import {Editor} from './editor'
import Link from 'next/link'

export async function LoadEditor({db,id,listing}:{db:Awaited<ReturnType<typeof manager>>;id?:string;listing:boolean}){
 const error=<p role="alert">تعذر جلب بيانات الصنف. <Link href="/manage">العودة للمخزون</Link></p>
 if(id&&!validId(id))return error
 const [categories,regions,suppliers,product,variants]=await Promise.all([
  db.from('catalog_categories').select('id,name_ar').eq('active',true).order('name_ar'),
  db.from('pricing_regions').select('id,name_ar').eq('active',true).order('name_ar'),
  db.from('inventory_suppliers').select('id,name_ar').eq('active',true).order('name_ar'),
  id?db.from('catalog_products').select('id,name_ar,description,brand_name,category_id,image_url,gallery_urls,specifications,active').eq('id',id).is('archived_at',null).single():null,
  id?db.from('catalog_variants').select('id,name_ar,sku,barcode,image_url,active,color_ar,size_ar,capacity_ar,material_ar').eq('product_id',id).order('sku').limit(51):null
 ])
 if(!categories.data||!regions.data||!suppliers.data||(id&&(!product?.data||!variants?.data)))return error
 const choices=variants?.data??[]
 if(choices.length>50)return <p>يتجاوز الصنف حد 50 خيارًا في هذا المحرر.</p>
 const prices=choices.length?await db.from('catalog_prices').select('variant_id,region_id,price_yer,active').in('variant_id',choices.map(v=>v.id)):null
 if(prices?.error||(prices?.data?.length??0)>=1000)return error
 return <Editor key={id||'new'} product={product?.data??null} token={crypto.randomUUID()} variants={choices} prices={prices?.data??[]} categories={categories.data} regions={regions.data} suppliers={suppliers.data} listing={listing} canPublish={process.env.OVERBACK_PRODUCT_LIFECYCLE_ENABLED==='true'}/>
}
