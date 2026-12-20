import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Notice } from '@/components/ui/notice'
import { MediaField } from '@/components/media-field'
import { itemData } from '@/console/stock/data'
import { visibility } from '@/console/stock/actions'
import { SaveForm } from '@/console/stock/save-form'
import type { PageProps } from '@/console/params'

export default async function Listing({params,searchParams}:PageProps & {params:Promise<{id:string}>}) {
  const {id} = await params
  const data = await itemData(id,true)
  const product = data.product!
  const status = (await searchParams).status
  return <div className="mx-auto grid w-full max-w-4xl gap-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2>{product.active?'تحرير عرض المنتج':'إضافة منتج من المخزون'}</h2>
      <Button asChild variant="outline" size="sm"><Link href="/admin/products">كل المنتجات</Link></Button>
    </div>
    {status==='published' && <Notice>نُشر المنتج في المتجر.</Notice>}
    {status==='saved' && <Notice>تم الحفظ.</Notice>}
    <Card>
      <h2>{product.name_ar}</h2><p className="whitespace-pre-wrap wrap-anywhere">{product.description}</p>
      <Link className="text-primary" href={'/admin/inventory/'+id}>تعديل بيانات الصنف والأسعار والكميات</Link>
    </Card>
    <SaveForm key={data.token} data={data}>
      <input type="hidden" name="name" value={product.name_ar}/>
      <input type="hidden" name="category" value={product.category_id}/>
      <input type="hidden" name="brand" value={product.brand_name ?? ''}/>
      <input type="hidden" name="description" value={product.description}/>
      <input type="hidden" name="specs" value={product.specifications.join('\n')}/>
      <Card><MediaField folder="products" multiple primaryInitial={product.image_url ?? ''} name="gallery"
        initial={product.gallery_urls.join('\n')} label="الصورة الرئيسية ومعرض المنتج" /></Card>
      <Card>
        <h2>صور الخيارات</h2>
        {data.variants.map((v,i) => {
          const fields = {old:JSON.stringify(v),previous:'[]',barcode:v.barcode,label:v.name_ar,color:v.color_ar,
            size:v.size_ar,capacity:v.capacity_ar,material:v.material_ar,enabled:v.active?'on':''}
          return <div key={v.id} className="grid gap-2 border-t pt-3">
            <input type="hidden" name="row" value={i}/>
            {Object.entries(fields).map(([k,val]) => <input key={k} type="hidden" name={i+'_'+k} value={val ?? ''}/>)}
            <MediaField folder="products" label={v.name_ar} name={i+'_image'} initial={v.image_url ?? ''} />
          </div>
        })}
        {!data.canPublish && <p>النشر غير مفعّل حاليًا. يمكنك حفظ الصور.</p>}
      </Card>
    </SaveForm>
    {product.active && data.canPublish && <details className="rounded-xl border bg-card p-4">
      <summary className="cursor-pointer text-destructive">إيقاف عرض المنتج</summary>
      <form className="mt-4" action={visibility}>
        <input type="hidden" name="id" value={id}/><input type="hidden" name="action" value="unpublish"/>
        <p>سيختفي من التطبيق وتبقى بياناته في المخزون.</p>
        <Button type="submit" variant="destructive" className="w-fit">تأكيد الإيقاف</Button>
      </form>
    </details>}
  </div>
}
