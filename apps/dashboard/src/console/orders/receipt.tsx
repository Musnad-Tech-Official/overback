import { loadTransferQueue } from '@overback/api'
import { isOrderReceiptPath } from '@overback/validation'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { reviewPayment, requestTransferCorrection } from '@/app/payments/actions'
import { loadReviewProofs, reviewSnapshot } from '@/lib/receipt-review'
import { requireManager } from '../access'

export async function Receipt({id}:{id:string}) {
  const {db} = await requireManager()
  const queue = await loadTransferQueue(db,0,undefined,id).catch(() => null)
  const t = queue?.rows.find(row => row.order_id===id)
  if (!t) return <p role="alert">تعذر تحميل التحويل.</p>
  const correction = process.env.OVERBACK_TRANSFER_CORRECTION_ENABLED==='true'
  const proof = correction && t.status==='submitted' ? reviewSnapshot(t,(await loadReviewProofs(db,[t]))[id]) : null
  const state = correction ? proof?.state : 'original'
  const canReview = t.status==='submitted' && isOrderReceiptPath(id,t.receipt_path) &&
    (state==='original' || state==='corrected') && (!correction || process.env.OVERBACK_RECEIPT_HASH_ENABLED==='true')
  const labels = {verified:'تم التحقق',awaiting_proof:'بانتظار الإيصال',submitted:'بانتظار المراجعة',rejected:'مرفوض'}
  return <Card className="print:hidden">
    <h2>التحويل · {labels[t.status]}</h2>
    <div>{t.destination_snapshot.provider} · <bdi>{t.destination_snapshot.account_number}</bdi> · <bdi>{t.expected_amount} {t.currency_code}</bdi></div>
    {t.customer_reference && <p>مرجع العميل <bdi>{t.customer_reference}</bdi></p>}
    {isOrderReceiptPath(id,t.receipt_path) && <a className="text-primary" href={'/payments/receipt/'+id+'?version='+t.receipt_path!.split('/')[1]} target="_blank" rel="noreferrer">فتح صورة الإيصال</a>}
    {t.status==='submitted' && !canReview && <p>{state==='pending'?'بانتظار تصحيح الإيصال.':'تعذر التحقق من نسخة الإيصال.'}</p>}
    {canReview && <>
      <p>تحقّق من وصول الحوالة في البنك أو المحفظة قبل الاعتماد.</p>
      {(['verify','correct','reject'] as const).map(action => {
        if (action==='correct' && !correction) return null
        const label = {verify:'تأكيد وصول المبلغ',correct:'طلب تصحيح الإيصال',reject:'رفض التحويل'}[action]
        return <details key={action}><summary className="cursor-pointer py-2 font-bold">{label}</summary>
          <form action={action==='correct'?requestTransferCorrection:reviewPayment}>
            <input type="hidden" name="origin" value="admin-order" />
            <input type="hidden" name="order_id" value={id} />
            <input type="hidden" name="action" value={action} />
            <input type="hidden" name="receipt_path" value={t.receipt_path ?? ''} />
            <input type="hidden" name="reviewed_path" value={t.receipt_path ?? ''} />
            <input type="hidden" name="reviewed_state" value={state} />
            {action==='verify' && <div className="grid gap-3 sm:grid-cols-2">
              <label>رقم الحوالة<Input name="reference" required dir="ltr" maxLength={120} /></label>
              <label>المبلغ المستلم<Input name="amount" required dir="ltr" inputMode="decimal" /></label>
            </div>}
            <label>{action==='verify'?'ملاحظة التحقق':'السبب'}<Input name="note" minLength={3} maxLength={500} required /></label>
            <Button type="submit" name="confirmed" value="yes" variant={action==='reject'?'destructive':'default'}>{label}</Button>
          </form>
        </details>
      })}
    </>}
  </Card>
}
