import { Landmark, Wallet } from 'lucide-react'
import { paymentDestinationSchema } from '@overback/validation'
import { Card } from '@/components/ui/card'
import { requireManager } from '@/console/access'
import { Pager } from '@/console/shell/list'
import { MethodDialog } from '@/console/payments/method'
import { pageNumber, read, type PageProps } from '@/console/params'

export default async function PaymentMethods({searchParams}:PageProps) {
  const {db} = await requireManager()
  const page = pageNumber(read(await searchParams,'page'))
  const start = (page-1)*25
  const [destinations,money] = await Promise.all([
    db.from('payment_destinations').select('*').order('provider').order('id').range(start,start+25),
    db.from('currencies').select('code').eq('enabled',true)
  ])
  if (destinations.error || money.error) throw Error('Payment methods unavailable')
  const currencies = money.data.map(c => String(c.code))
  const methods = paymentDestinationSchema.array().parse(destinations.data)
  const removable = process.env.OVERBACK_PAYMENT_DESTINATION_DELETE_ENABLED==='true'
  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2>البنوك والمحافظ</h2>
      <MethodDialog currencies={currencies}/>
    </div>
    <Card className="gap-0">
      {!methods.length && <p className="py-8 text-center">لا توجد وسائل دفع في هذه الصفحة.</p>}
      {methods.slice(0,25).map(m => {
        const Icon = m.kind==='bank'?Landmark:Wallet
        return <div key={m.id} className="flex items-center gap-3 border-b border-border py-3 last:border-0">
          {m.logo_path ? <img width="40" height="40" className="size-10 rounded-lg bg-white object-contain" alt=""
            src={db.storage.from('catalog-media').getPublicUrl(m.logo_path).data.publicUrl} /> : <Icon size={22}/>}
          <div className="min-w-0 flex-1">
            <b className="block truncate">{m.provider}</b>
            <bdi dir="ltr" className="block truncate text-start text-xs text-muted-foreground" style={{textAlign:'right'}}>{m.account_number} · {m.currency_code}</bdi>
          </div>
          <span className={m.active?'text-xs text-[var(--success)]':'text-xs text-muted-foreground'}>{m.active?'مفعّلة':'متوقفة'}</span>
          <MethodDialog method={m} currencies={currencies} removable={removable}/>
        </div>
      })}
      <Pager path="/admin/payments" filters={{}} page={page} more={methods.length>25}/>
    </Card>
  </>
}
