import { notFound } from 'next/navigation'
import { requireManager } from '../access'
import { validId } from '@/lib/catalog-admin'
import { receiptNamePattern } from '@/lib/inventory-admin'
import { loadInventoryAvailability } from '@/lib/inventory-availability'
import type { EditorData } from './model'

export async function stockPage(search: string, page: number, active?: boolean) {
  const { db } = await requireManager()
  let query = db.from('catalog_products').select('id,name_ar,description,active,image_url').is('archived_at',null)
  if (active !== undefined) query = query.eq('active',active)
  if (search) {
    const exact = /^[a-zA-Z0-9_-]{1,64}$/.test(search) ?
      await db.from('catalog_variants').select('product_id').or('sku.eq.'+search+',barcode.eq.'+search).limit(2) : null
    if (exact?.error) throw exact.error
    query = exact?.data?.length ? query.in('id',exact.data.map(v => v.product_id)) :
      query.ilike('name_ar',receiptNamePattern(search.replaceAll('*','')))
  }
  const start = (page - 1) * 15
  const { data, error } = await query.order('created_at',{ascending:false}).order('id').range(start,start+15)
  if (error) throw error
  const items = data.slice(0,15)
  const variants = items.length ? await db.from('catalog_variants').select('id,product_id,active').in('product_id',items.map(p => p.id)).limit(751) : null
  const rows = variants?.data ?? []
  let available: Map<string,string> | null = new Map()
  try {
    if (variants?.error || rows.length > 750) throw Error('Incomplete variants')
    for (let i=0; i<rows.length; i+=50) {
      const ids = rows.slice(i,i+50).map(v => v.id)
      const balances = await db.from('inventory_balances').select('variant_id').in('variant_id',ids)
      if (balances.error) throw balances.error
      const batch = await loadInventoryAvailability(db,balances.data.map(b => b.variant_id))
      batch.forEach((balance,id) => available?.set(id,balance.available))
    }
  } catch { available = null }
  return { more: data.length > 15, items: items.map(item => {
    const options = rows.filter(v => v.product_id === item.id && (active !== true || v.active))
    const quantity = available && options.reduce((n,v) => n + BigInt(available?.get(v.id) ?? 0),BigInt(0))
    return { ...item, quantity: quantity?.toString() ?? '—' }
  }) }
}

export async function itemData(id?: string, listing = false): Promise<EditorData> {
  const { db } = await requireManager()
  if ((listing && !id) || (id && !validId(id))) notFound()
  const [categories, regions, suppliers, product, variants] = await Promise.all([
    listing ? null : db.from('catalog_categories').select('id,name_ar').eq('active',true).order('name_ar'),
    db.from('pricing_regions').select('id,name_ar').eq('active',true).order('name_ar'),
    listing ? null : db.from('inventory_suppliers').select('id,name_ar').eq('active',true).order('name_ar'),
    id ? db.from('catalog_products').select('id,name_ar,description,brand_name,category_id,image_url,gallery_urls,specifications,active').eq('id',id).is('archived_at',null).maybeSingle() : null,
    id ? db.from('catalog_variants').select('id,name_ar,sku,barcode,image_url,active,color_ar,size_ar,capacity_ar,material_ar').eq('product_id',id).order('sku').limit(51) : null
  ])
  if (categories?.error || regions.error || suppliers?.error || product?.error || variants?.error) throw Error('Item lookup failed')
  if (id && !product?.data) notFound()
  const options = variants?.data ?? []
  if (options.length > 50) throw Error('Option limit exceeded')
  const prices = options.length ? await db.from('catalog_prices').select('variant_id,region_id,price_yer,active').in('variant_id',options.map(v => v.id)) : null
  if (prices?.error || (prices?.data?.length ?? 0) >= 1000) throw Error('Incomplete price matrix')
  return { product:product?.data ?? null, variants:options, prices:prices?.data ?? [], categories:categories?.data ?? [],
    regions:regions.data, suppliers:suppliers?.data ?? [], token:crypto.randomUUID(), listing,
    canPublish:process.env.OVERBACK_PRODUCT_LIFECYCLE_ENABLED === 'true' }
}
