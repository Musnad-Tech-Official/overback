'use client'
import Link from 'next/link'
import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect } from '@/components/ui/native-select'
import { blankAxes, buildOptions, optionName } from '@/lib/product-option-builder'
import type { EditorData, Variant } from './model'
import { SaveForm } from './save-form'

const attributes = {color_ar:'اللون',size_ar:'المقاس',capacity_ar:'السعة',material_ar:'الخامة'} as const
const fields = Object.keys(attributes) as (keyof typeof attributes)[]
type Row = { key:string; option:Partial<Variant> }
const single = ():Row => ({key:crypto.randomUUID(),option:{}})
const grid = 'grid gap-3 sm:grid-cols-2'

export function StockEditor({data}:{data:EditorData}) {
  const {product,variants,prices,categories,regions,suppliers} = data
  const [rows,setRows] = useState<Row[]>(() => variants.length ? variants.map(option => ({key:option.id,option})) : [{key:'first',option:{}}])
  const [axes,setAxes] = useState(blankAxes)
  const [quantities,setQuantities] = useState<Record<string,string>>({})
  const [confirm,setConfirm] = useState(false)
  const receiving = rows.some(row => Number(quantities[row.key]) > 0)
  const options = buildOptions(axes)
  return <SaveForm data={data}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2>{product?'تعديل الصنف':'إضافة صنف'}</h2>
      <Button asChild variant="outline" size="sm"><Link href="/admin/inventory">كل الأصناف</Link></Button>
    </div>
    <Card>
      <div className={grid}>
        <label>اسم الصنف<Input required name="name" maxLength={180} defaultValue={product?.name_ar} /></label>
        <label>التصنيف<NativeSelect name="category" required defaultValue={product?.category_id ?? ''}>
          <option value="" disabled>اختر التصنيف</option>
          {product && !categories.some(c => c.id===product.category_id) && <option value={product.category_id} disabled>التصنيف غير مفعّل</option>}
          {categories.map(c => <option key={c.id} value={c.id}>{c.name_ar}</option>)}
        </NativeSelect></label>
      </div>
      <label>وصف المنتج<Textarea name="description" maxLength={4000} defaultValue={product?.description} /></label>
      <details><summary className="cursor-pointer">العلامة التجارية والمواصفات</summary>
        <div className={grid+' mt-3'}>
          <label>العلامة التجارية<Input name="brand" defaultValue={product?.brand_name ?? ''} maxLength={100}/></label>
          <label>المواصفات<Textarea name="specs" defaultValue={product?.specifications.join('\n')} placeholder="المادة: قطن" /></label>
        </div>
      </details>
      <input type="hidden" name="image_url" value={product?.image_url ?? ''} />
      <input type="hidden" name="gallery" value={product?.gallery_urls.join('\n') ?? ''} />
      {regions.map(r => <input key={r.id} type="hidden" name="region" value={r.id}/>)}
    </Card>
    {!product && <Card><details>
      <summary className="cursor-pointer font-bold">إنشاء خيارات حسب اللون أو المقاس</summary>
      <div className={grid+' my-3'}>{fields.map(field =>
        <label key={field}>{attributes[field]}<Input placeholder={field==='color_ar'?'أسود، أبيض':'افصل القيم بفاصلة'} value={axes[field]}
          onChange={e => {setAxes({...axes,[field]:e.target.value});setConfirm(false)}} /></label>
      )}</div>
      {options.error && <p role="alert">{options.error}</p>}
      <Button type="button" variant="outline" disabled={!options.rows.length} onClick={() => {
        if (!confirm) return setConfirm(true)
        setRows(options.rows.map(v => ({key:crypto.randomUUID(),option:{...v,name_ar:optionName(v)}})))
        setQuantities({});setConfirm(false)
      }}>{confirm?'تأكيد استبدال الخيارات ومدخلاتها':'توليد الخيارات ('+options.rows.length+')'}</Button>
    </details></Card>}
    {rows.map(({key,option:v},index) => {
      const prefix = index+'_'
      const existing = v.id ? prices.filter(p => p.variant_id===v.id) : []
      const adding = Number(quantities[key]) > 0
      return <Card key={key}>
        <div className="flex items-center justify-between">
          <h2>{v.name_ar || (rows.length===1?'السعر والكمية':'الخيار '+(index+1))}</h2>
          {!v.id && rows.length>1 && <Button type="button" aria-label="إزالة الخيار" size="icon" variant="ghost"
            onClick={() => setRows(rows.filter(r => r.key!==key))}><Trash2 /></Button>}
        </div>
        <input type="hidden" name="row" value={index}/>
        <input type="hidden" name={prefix+'old'} value={JSON.stringify(v.id?v:null)} />
        <input type="hidden" name={prefix+'previous'} value={JSON.stringify(existing)} />
        <input type="hidden" name={prefix+'image'} value={v.image_url ?? ''} />
        <div className={grid}>
          {(rows.length>1 || v.id) && <label>اسم الخيار<Input name={prefix+'label'} defaultValue={v.name_ar} maxLength={120} /></label>}
          {!existing.length && <label>سعر البيع بالريال اليمني<Input name={prefix+'base'} inputMode="numeric" pattern="[0-9]+" /></label>}
          <label>{product?'كمية إضافية':'الكمية الواردة'}<Input type="number" min={0} placeholder="0" name={prefix+'qty'} onChange={e => setQuantities({...quantities,[key]:e.target.value})}/></label>
          {adding && <label>تكلفة الوحدة بالريال اليمني<Input name={prefix+'cost'} inputMode="decimal" required /></label>}
        </div>
        <details open={existing.length>0}><summary className="cursor-pointer">أسعار المناطق</summary>
          <div className={grid+' mt-3'}>{regions.map(r => {
            const price = existing.find(p => p.region_id===r.id)
            return <label key={r.id}>{r.name_ar}{price && !price.active?' (متوقف)':''}
              <Input name={prefix+r.id} inputMode="numeric" defaultValue={price?.price_yer} placeholder={existing.length?'غير محدد':'سعر البيع'} />
            </label>
          })}</div>
          {!regions.length && <p>لا توجد مناطق تسعير مفعّلة.</p>}
        </details>
        <details><summary className="cursor-pointer">خصائص الخيار والباركود</summary>
          <div className={grid+' mt-3'}>
            {fields.map(field => <label key={field}>{attributes[field]}<Input name={prefix+field.replace('_ar','')} defaultValue={v[field] ?? ''} /></label>)}
            <label>باركود المصنع<Input name={prefix+'barcode'} defaultValue={v.barcode ?? ''} dir="ltr" /></label>
            {!v.id && <label>حد تنبيه الكمية<Input type="number" name={prefix+'threshold'} min={0}/></label>}
            {adding && <><label>الدفعة<Input name={prefix+'lot'} /></label><label>تاريخ الصلاحية<Input name={prefix+'expiry'} type="date" /></label></>}
          </div>
        </details>
        {v.id ? <label className="!flex items-center"><input type="checkbox" name={prefix+'enabled'} defaultChecked={v.active}/>خيار مفعّل</label> :
          <input type="hidden" name={prefix+'enabled'} value="on" />}
      </Card>
    })}
    {rows.length<50 && <Button type="button" variant="outline" onClick={() => setRows([...rows,single()])}><Plus />إضافة خيار</Button>}
    {receiving && <Card>
      <h2>تسجيل شراء آجل</h2><p>تُضاف تكلفة الكمية الواردة إلى مستحقات المورد عند الحفظ.</p>
      <div className={grid}><label>المورد<NativeSelect required name="supplier" defaultValue="">
        <option value="" disabled>اختر المورد</option>
        {suppliers.map(s => <option key={s.id} value={s.id}>{s.name_ar}</option>)}
      </NativeSelect></label><label>رقم الفاتورة<Input name="ref" placeholder="تلقائي" maxLength={120} /></label></div>
      {!suppliers.length && <p role="alert">لا يوجد مورد مفعّل. يمكنك حفظ الصنف دون كمية.</p>}
    </Card>}
  </SaveForm>
}
