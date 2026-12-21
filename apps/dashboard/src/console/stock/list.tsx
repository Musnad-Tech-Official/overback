import Link from 'next/link'
import { ChevronLeft, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Notice } from '@/components/ui/notice'
import { read, pageNumber, type Query } from '../params'
import { SearchBar, Pager } from '../shell/list'
import { ScanCode } from './scan'
import { stockPage } from './data'

export async function StockList({query,store=false}:{query:Query;store?:boolean}) {
  const pick = store && query.pick === '1'
  const q = read(query,'q').slice(0,80), page = pageNumber(read(query,'page'))
  const path = store ? '/admin/products' : '/admin/inventory'
  const filters: Record<string,string> = pick ? {pick:'1'} : {}
  const {items,more} = await stockPage(q,page,store ? !pick : undefined)
  return <>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2>{pick ? 'اختر صنفًا من المخزون' : store ? 'المنتجات المنشورة' : 'جميع الأصناف'}</h2>
      {pick ? <Button asChild variant="outline"><Link href={path}>إلغاء</Link></Button> :
        <Button asChild><Link href={store ? path+'?pick=1' : path+'/new'}><Plus />{store?'إضافة منتج':'إضافة صنف'}</Link></Button>}
    </div>
    {query.status && <Notice error={query.status!=='unpublish'}>{query.status==='unpublish'?'تم إيقاف العرض واحتفظنا بالصنف في المخزون.':'تعذر تغيير حالة العرض. راجع بيانات المنتج.'}</Notice>}
    <Card>
      <SearchBar path={path} q={q} filters={filters} label="اسم الصنف أو الرمز"><ScanCode path={path} filters={filters}/></SearchBar>
      {!items.length && <p className="py-8 text-center">{q?'لا توجد نتائج مطابقة.':pick?'لا توجد أصناف غير منشورة.':store?'لا توجد منتجات منشورة.':'لا توجد أصناف في المخزون.'}</p>}
      <div className="divide-y">{items.map(item => <Link key={item.id} href={path+'/'+item.id} prefetch={false}
        className="flex items-center gap-3 py-4 hover:text-primary">
        <div className="min-w-0 flex-1"><strong className="block truncate">{item.name_ar}</strong>
          <span className="block truncate text-xs text-muted-foreground">{pick ? item.description : item.active?'منشور':'غير منشور'}</span>
        </div>
        <span>المتاح <b>{item.quantity}</b></span><ChevronLeft size={16} />
      </Link>)}</div>
      {pick && <Button variant="link" asChild><Link href="/admin/inventory/new">إضافة صنف جديد للمخزون</Link></Button>}
      <Pager path={path} filters={{...filters,q}} page={page} more={more} />
    </Card>
  </>
}
