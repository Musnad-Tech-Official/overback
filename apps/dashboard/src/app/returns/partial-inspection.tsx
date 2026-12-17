'use client';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Checkbox } from '../../components/ui/checkbox';
import { Input } from '../../components/ui/input';
import { Notice } from '../../components/ui/notice';
import { summarizeInspection, type ReturnDetail } from '../../lib/partial-inspection';
import { inspectPartial } from './actions';

export function PartialInspection({ detail, page }: { detail: ReturnDetail; page: number }) {
  const [input, setInput] = useState(() => Object.fromEntries(detail.lots.map((lot) => [lot.lot_id, '0'])));
  const [confirmed, setConfirmed] = useState(false);
  const summary = summarizeInspection(detail, input);
  return (
    <form action={inspectPartial} className="grid min-w-0 gap-3">
      <input type="hidden" name="id" value={detail.id} />
      <input type="hidden" name="page" value={page} />
      <p className="text-sm text-muted-foreground">
        أدخل عدد القطع الصالحة للبيع في كل دفعة. تُسجّل بقية القطع المستلمة كقطع غير صالحة للبيع.
      </p>
      {summary.rows.map(({ item, lots, valid, excess, restock }) => (
        <fieldset className="grid min-w-0 gap-2 rounded-xl border border-border p-3" key={item.variant_id}>
          <legend className="max-w-full break-words px-1 font-bold">
            {item.product_name} · {item.variant_name}
          </legend>
          <p className="text-sm">
            الكمية المرتجعة <bdi>{item.quantity}</bdi>
          </p>
          {lots.map((lot) => (
            <label
              key={lot.lot_id}
              className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-sm"
            >
              <span className="min-w-0 break-all">
                دفعة <bdi>{lot.lot_code}</bdi>
                <span className="block text-muted-foreground">
                  {lot.expired ? 'منتهية الصلاحية' : 'الحد الأعلى ' + lot.quantity}
                </span>
              </span>
              <Input
                className="!w-20 text-center"
                aria-label={'الصالح للبيع من دفعة ' + lot.lot_code}
                type="number"
                inputMode="numeric"
                min={0}
                max={lot.expired ? 0 : lot.quantity}
                required
                readOnly={lot.expired}
                name={'lot:' + lot.lot_id}
                value={input[lot.lot_id] ?? ''}
                aria-invalid={!valid}
                onChange={(e) => {
                  setConfirmed(false);
                  setInput({ ...input, [lot.lot_id]: e.currentTarget.value });
                }}
              />
            </label>
          ))}
          {!valid && (
            <p role="alert" className="text-sm text-destructive">
              {!lots.length
                ? 'تعذر تحميل الدفعات الأصلية.'
                : excess
                  ? 'مجموع الدفعات ' + restock + ' يتجاوز الكمية المرتجعة ' + item.quantity + '.'
                  : 'راجع الكمية المسموح بها لكل دفعة.'}
            </p>
          )}
        </fieldset>
      ))}
      <div aria-live="polite">
        {summary.valid ? (
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted p-3 text-sm">
            <span>
              يعود للمخزون <bdi className="block text-lg font-bold">{summary.restock}</bdi>
            </span>
            <span>
              غير صالح للبيع <bdi className="block text-lg font-bold">{summary.discard}</bdi>
            </span>
          </div>
        ) : (
          <Notice error>راجع الكميات قبل تسجيل الفحص.</Notice>
        )}
      </div>
      <label>
        ملاحظات الفحص
        <Input name="note" required minLength={3} maxLength={500} />
      </label>
      <label className="operation-check">
        <Checkbox
          name="confirmed"
          value="yes"
          checked={confirmed}
          onCheckedChange={(v) => setConfirmed(v === true)}
          disabled={!summary.valid}
          required
        />
        {summary.valid && summary.restock === 0
          ? 'استلمت جميع القطع وفحصتها، ولا توجد قطعة صالحة للبيع.'
          : 'استلمت جميع القطع وفحصتها وتحققت من الكميات.'}
      </label>
      <Button type="submit" disabled={!confirmed || !summary.valid} pendingLabel="جارٍ تسجيل الفحص…">
        تسجيل الفحص
      </Button>
    </form>
  );
}
