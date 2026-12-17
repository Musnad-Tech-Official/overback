'use client';
import { useState } from 'react';
import { useFormStatus } from 'react-dom';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { SubmitButton } from '../../components/ui/submit-button';
import { Checkbox } from '../../components/ui/checkbox';
import { Notice } from '../../components/ui/notice';
import { sameCollectionAmount } from '../../lib/courier-workspace';
import { updateDelivery } from './actions';

type Props = { orderId: string; due: string; currency: string; prepaid: boolean };
type Outcome = 'delivered' | 'delivery_failed';

export function DeliveryForm(props: Props) {
  return (
    <form action={updateDelivery} className="grid gap-3">
      <OutcomeFields {...props} />
    </form>
  );
}
function OutcomeFields({ orderId, due, currency, prepaid }: Props) {
  const { pending } = useFormStatus();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const failed = outcome === 'delivery_failed';
  const collect = !prepaid && outcome === 'delivered';
  const matches = !collect || sameCollectionAmount(amount, due);
  const valid = matches && note.trim().length >= 3;
  function choose(next: Outcome | null) {
    setOutcome(next);
    setConfirmed(false);
    setAmount('');
    setNote('');
  }
  if (!outcome)
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        <Button type="button" onClick={() => choose('delivered')}>
          تأكيد التسليم
        </Button>
        <Button type="button" variant="outline" onClick={() => choose('delivery_failed')}>
          تعذر التوصيل
        </Button>
      </div>
    );
  return (
    <>
      <input type="hidden" name="order_id" value={orderId} />
      <input type="hidden" name="outcome" value={outcome} />
      {failed && <Notice>لا تسجّل تحصيلًا. أعد الطلب إلى المخزن ليؤكد الموظف استلامه.</Notice>}
      {collect ? (
        <label className="grid gap-1">
          المبلغ المستلم فعليًا ({currency})
          <Input
            name="amount"
            dir="ltr"
            inputMode="decimal"
            autoComplete="off"
            maxLength={27}
            required
            disabled={pending}
            value={amount}
            aria-invalid={!!amount && !matches}
            onChange={(e) => {
              setAmount(e.target.value);
              setConfirmed(false);
            }}
          />
        </label>
      ) : (
        <input type="hidden" name="amount" value="0" />
      )}
      {collect && amount && !matches && (
        <Notice error>
          يجب أن يطابق المبلغ المستلم{' '}
          <bdi>
            {due} {currency}
          </bdi>
          .
        </Notice>
      )}
      <label className="grid gap-1">
        {failed ? 'سبب التعذر' : 'ملاحظة التسليم'}
        <Input
          name="note"
          required
          minLength={3}
          maxLength={500}
          value={note}
          disabled={pending}
          onChange={(e) => {
            setNote(e.target.value);
            setConfirmed(false);
          }}
        />
      </label>
      <label className="courier-check">
        <Checkbox
          name="confirmed"
          value="yes"
          required
          disabled={pending || !valid}
          checked={confirmed}
          onCheckedChange={(v) => setConfirmed(v === true)}
        />
        {failed
          ? 'لم أستلم أي مبلغ وسأعيد البضاعة للمخزن.'
          : prepaid
            ? 'سلّمت الطلب المدفوع دون تحصيل إضافي.'
            : 'سلّمت كامل الطلب وتحققت من المبلغ المستلم.'}
      </label>
      <SubmitButton variant={failed ? 'outline' : 'default'} disabled={!confirmed || !valid || pending}>
        {failed ? 'تسجيل تعذر التوصيل' : 'تسجيل التسليم'}
      </SubmitButton>
      <Button type="button" variant="ghost" disabled={pending} onClick={() => choose(null)}>
        رجوع
      </Button>
    </>
  );
}
