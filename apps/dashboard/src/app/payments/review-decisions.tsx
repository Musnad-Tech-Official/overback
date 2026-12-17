import { Disclosure, DisclosureTrigger, DisclosureContent } from '../../components/ui/disclosure';
import { Checkbox } from '../../components/ui/checkbox';
import { Input } from '../../components/ui/input';
import { Notice } from '../../components/ui/notice';
import { SubmitButton } from '../../components/ui/submit-button';
import { requestTransferCorrection, reviewPayment } from './actions';
import { reviewSnapshot, type Transfer } from '../../lib/receipt-review';

export function ReviewDecisions({
  transfer: t,
  raw,
  correctionsEnabled,
  hashEnabled,
  now,
}: {
  transfer: Transfer;
  raw: unknown;
  correctionsEnabled: boolean;
  hashEnabled: boolean;
  now: number;
}) {
  if (t.status !== 'submitted' && !(t.status === 'awaiting_proof' && Date.parse(t.proof_due_at) <= now))
    return null;
  const proof = correctionsEnabled ? reviewSnapshot(t, raw) : null;
  if (correctionsEnabled && (!proof || !hashEnabled))
    return <Notice error>تعذر التحقق من حالة الإثبات. حدّث القائمة قبل اتخاذ أي قرار.</Notice>;
  const state = proof?.state ?? (t.status === 'submitted' ? 'original' : 'awaiting');
  const pending = proof?.state === 'pending';
  const verifyAllowed = t.status === 'submitted' && !pending && (!hashEnabled || !!t.receipt_path);
  return (
    <section
      className="grid min-w-0 gap-2 border-t border-border pt-2"
      aria-label={'قرارات التحويل ' + t.order_id.slice(0, 8)}
    >
      {proof?.state === 'corrected' && (
        <Notice>استلمنا إثباتًا مصححًا. راجع الصورة الجديدة ومرجع التحويل قبل القرار.</Notice>
      )}
      {proof?.state === 'pending' && (
        <div className="grid gap-1 rounded-lg border border-border bg-muted p-3">
          <strong>{Date.parse(proof.due) <= now ? 'انتهت مهلة التصحيح' : 'بانتظار إثبات مصحح'}</strong>
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{proof.note}</p>
          <p className="text-xs text-muted-foreground">
            نهاية المهلة بتوقيت عدن{' '}
            <time dateTime={proof.due}>
              {new Date(proof.due).toLocaleString('ar-YE', { timeZone: 'Asia/Aden' })}
            </time>
          </p>
          <p>الصورة المعروضة هي السابقة. لا يمكن الاعتماد قبل استلام التصحيح.</p>
        </div>
      )}
      {verifyAllowed && (
        <Disclosure>
          <DisclosureTrigger className="cursor-pointer font-bold">
            التحقق من الأموال المستلمة
          </DisclosureTrigger>
          <DisclosureContent>
            <form action={reviewPayment} className="grid gap-3 mt-3">
              <input type="hidden" name="order_id" value={t.order_id} />
              <input type="hidden" name="action" value="verify" />
              <input type="hidden" name="receipt_path" value={t.receipt_path ?? ''} />
              <label>
                المرجع الفعلي من كشف الحساب
                <Input name="reference" dir="ltr" required maxLength={120} />
              </label>
              <label>
                المبلغ المستلم فعلياً ({t.currency_code})
                <Input name="amount" dir="ltr" inputMode="decimal" required maxLength={27} />
              </label>
              <label>
                ملاحظات التحقق
                <Input name="note" required minLength={3} maxLength={500} />
              </label>
              <label className="flex items-center gap-2">
                <Checkbox name="confirmed" value="yes" required />
                تحققت من وصول كامل المبلغ بالعملة المحددة إلى الحساب الفعلي، وليس من الصورة فقط.
              </label>
              <SubmitButton>اعتماد التحويل</SubmitButton>
            </form>
          </DisclosureContent>
        </Disclosure>
      )}
      {proof?.state === 'original' && (
        <Disclosure>
          <DisclosureTrigger className="cursor-pointer font-bold">
            طلب تصحيح الإثبات دون إلغاء الطلب
          </DisclosureTrigger>
          <DisclosureContent>
            <form action={requestTransferCorrection} className="grid gap-3 mt-3">
              <input type="hidden" name="order_id" value={t.order_id} />
              <label>
                ما المطلوب تصحيحه؟
                <Input name="note" required minLength={3} maxLength={500} />
              </label>
              <label className="flex items-center gap-2">
                <Checkbox name="confirmed" value="yes" required />
                أطلب إثباتاً جديداً للعملية نفسها وليس حوالة إضافية.
              </label>
              <SubmitButton variant="outline">طلب التصحيح</SubmitButton>
            </form>
          </DisclosureContent>
        </Disclosure>
      )}
      <Disclosure>
        <DisclosureTrigger className="cursor-pointer font-bold text-destructive">
          رفض التحويل وإلغاء الطلب
        </DisclosureTrigger>
        <DisclosureContent>
          <form action={reviewPayment} className="grid gap-3 mt-3">
            <input type="hidden" name="order_id" value={t.order_id} />
            <input type="hidden" name="action" value="reject" />
            <input type="hidden" name="reviewed_path" value={t.receipt_path ?? ''} />
            <input type="hidden" name="reviewed_state" value={state} />
            <Notice error>
              سيؤدي الرفض إلى إلغاء الطلب وتحرير المخزون. إذا كان الإيصال غير واضح، راجع حالة التصحيح أولاً.
            </Notice>
            <label>
              سبب الرفض
              <Input name="note" required minLength={3} maxLength={500} />
            </label>
            <label className="flex items-center gap-2">
              <Checkbox name="confirmed" value="yes" required />
              تحققت من عدم استلام أي أموال لهذا الطلب. سيُلغى الطلب ويُحرر المخزون.
            </label>
            <SubmitButton variant="danger">رفض التحويل</SubmitButton>
          </form>
        </DisclosureContent>
      </Disclosure>
    </section>
  );
}
