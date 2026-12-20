import Link from 'next/link'
import { notFound } from 'next/navigation'
import { listCouriers, loadAssignments, loadOrders, orderStatusLabels } from '@overback/api'
import { idSchema } from '@overback/validation'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Notice } from '@/components/ui/notice'
import { NativeSelect } from '@/components/ui/native-select'
import { requireManager } from '@/console/access'
import { Print } from '@/console/shell/print'
import { advance } from '@/console/orders/actions'
import { Receipt } from '@/console/orders/receipt'
import { read, type PageProps } from '@/console/params'

const messages:Record<string,string> = {
  saved:'تم تحديث الطلب.',invalid:'راجع البيانات المدخلة.',courier:'المندوب غير متاح.',
  'duplicate-image':'هذا الإيصال مستخدم في طلب آخر.',payment:'تحقق من التحويل أولًا.'
}

export default async function Order({params,searchParams}:PageProps & {params:Promise<{id:string}>}) {
  const {db} = await requireManager()
  const {id} = await params
  if (!idSchema.safeParse(id).success) notFound()
  const {rows} = await loadOrders(db,{orderId:id,page:0,includeReference:process.env.OVERBACK_ORDER_DISPLAY_ENABLED==='true'})
  const order = rows.find(o => o.id===id)
  if (!order) notFound()
  const {address_snapshot:address,quote,status,currency_code:currency} = order
  const transfer = order.payment_method==='manual_transfer'
  const result = read(await searchParams,'result')
  const ready = status==='ready_for_dispatch'
  const team = ready ? await Promise.all([listCouriers(db),loadAssignments(db,[id])]).catch(() => null) : null
  const assigned = team?.[1].find(a => a.order_id===id)?.courier_id
  function step(action:string,label:string,children?:React.ReactNode) {
    return <details className="border-t py-2">
      <summary className="cursor-pointer py-2 font-bold text-primary">{label}</summary>
      <form action={advance}>
        <input type="hidden" name="id" value={id}/>
        <input type="hidden" name="action" value={action}/>
        {children}
        <Button type="submit" name="confirmed" value="yes" variant={action==='cancel'?'destructive':'default'}>تأكيد · {label}</Button>
      </form>
    </details>
  }
  return <div className="mx-auto grid w-full max-w-4xl gap-4">
    <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
      <Link href="/admin/orders">كل الطلبات</Link><Print label="طباعة الفاتورة"/>
    </div>
    {result && <Notice error={result!=='saved'}>{Object.hasOwn(messages,result)?messages[result]:'تعذر تأكيد التغيير. راجع حالة الطلب.'}</Notice>}
    <Card>
      <div className="flex flex-wrap justify-between gap-2">
        <h2>طلب <bdi>{order.order_number?'OB-'+order.order_number:id.slice(0,8)}</bdi></h2>
        <b>{orderStatusLabels[status]}</b>
      </div>
      <b>{address.recipient}</b>
      <a className="text-primary" href={'tel:'+address.phone}><bdi dir="ltr">{address.phone}</bdi></a>
      <p className="wrap-anywhere">{[address.region_name,address.area_name,address.details].filter(Boolean).join('، ')}</p>
      {order.customer_order_lines.map(line => <div key={line.variant_id} className="flex flex-wrap justify-between gap-2 border-t pt-3">
        <span>{line.product_name} · {line.variant_name}</span>
        <bdi>{line.quantity} × {quote.lines.find(l => l.variant_id===line.variant_id)?.unit_display ?? '—'} {currency}</bdi>
      </div>)}
      <dl className="grid gap-2 border-t pt-3">
        {[['المنتجات',quote.products_display],['التوصيل',quote.delivery_display],['الإجمالي',quote.total_display]].map(([label,value]) =>
          <div className="flex justify-between last:font-bold" key={label}><dt>{label}</dt><dd><bdi>{value} {currency}</bdi></dd></div>)}
      </dl>
      <p>{transfer?'تحويل بنكي أو محفظة':'الدفع عند الاستلام'}</p>
    </Card>
    {transfer && <Receipt id={id}/>}
    {['pending_confirmation','confirmed','preparing','ready_for_dispatch'].includes(status) && <Card className="print:hidden">
      <h2>إدارة الطلب</h2>
      {status==='pending_confirmation' && step('confirm','تأكيد الطلب')}
      {status==='pending_confirmation' && !transfer && step('cancel','إلغاء الطلب')}
      {status==='confirmed' && step('prepare','بدء التجهيز')}
      {status==='preparing' && step('ready','جاهز للتسليم')}
      {ready && (!team ? <p>تعذر جلب المندوبين.</p> : !team[0].length ? <p>لا يوجد مندوب متاح.</p> :
        step('assign',assigned?'تغيير المندوب':'تعيين مندوب',<NativeSelect aria-label="المندوب" name="courier" required defaultValue={assigned ?? ''}>
          <option value="" disabled>اختر المندوب</option>
          {team[0].map(c => <option key={c.user_id} value={c.user_id}>{c.label}</option>)}
        </NativeSelect>))}
      {assigned && <p>المندوب الحالي · {team?.[0].find(c => c.user_id===assigned)?.label ?? 'غير متاح'}</p>}
      {assigned && process.env.OVERBACK_DISPATCH_TEST_ENABLED==='true' && step('dispatch','تسليم الطلب للمندوب')}
    </Card>}
  </div>
}
