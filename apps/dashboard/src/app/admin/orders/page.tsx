import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { loadOrders, orderStatusLabels } from '@overback/api'
import { codOrderStatusSchema } from '@overback/validation'
import { Card } from '@/components/ui/card'
import { NativeSelect } from '@/components/ui/native-select'
import { SearchBar, Pager } from '@/console/shell/list'
import { requireManager } from '@/console/access'
import { pageNumber, read, type PageProps } from '@/console/params'

export default async function Orders({searchParams}: PageProps) {
  const {db} = await requireManager()
  const query = await searchParams
  const q = read(query,'q').slice(0,80), page = pageNumber(read(query,'page'))
  const status = codOrderStatusSchema.safeParse(read(query,'status')).data
  const path = '/admin/orders'
  const result = await loadOrders(db,{page:page-1,status,staffSearch:q,includeReference:process.env.OVERBACK_ORDER_DISPLAY_ENABLED==='true'})
  return <Card>
    <SearchBar path={path} q={q} filters={{}} label="اسم العميل أو الهاتف أو رقم الطلب">
      <div className="w-40"><NativeSelect key={status ?? 'all'} name="status" aria-label="حالة الطلب" defaultValue={status ?? ''}>
        <option value="">كل الحالات</option>
        {Object.entries(orderStatusLabels).map(([id,name]) => <option key={id} value={id}>{name}</option>)}
      </NativeSelect></div>
    </SearchBar>
    {!result.rows.length && <p className="py-8 text-center">لا توجد طلبات مطابقة.</p>}
    <div className="divide-y">{result.rows.map(o => <Link key={o.id} href={path+'/'+o.id} prefetch={false}
      className="flex items-center gap-3 py-4 hover:text-primary">
      <div className="min-w-0 flex-1"><strong className="block truncate">{o.address_snapshot.recipient}</strong>
        <small>طلب <bdi>{o.order_number?'OB-'+o.order_number:o.id.slice(0,8)}</bdi> · {o.payment_method==='manual_transfer'?'تحويل':'عند الاستلام'}</small>
      </div>
      <div className="text-end"><bdi className="block">{o.quote.total_display} {o.currency_code}</bdi>
        <span className="text-xs text-muted-foreground">{orderStatusLabels[o.status]}</span></div><ChevronLeft size={16}/>
    </Link>)}</div>
    <Pager page={page} more={result.more} path={path} filters={{q,status:status ?? ''}} />
  </Card>
}
