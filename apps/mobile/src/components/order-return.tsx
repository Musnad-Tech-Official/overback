import { useRef, useState } from 'react';
import { View } from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  loadMyReturnSummaries,
  loadMyPartialOptions,
  requestMyReturn,
  requestMyPartialReturn,
} from '@overback/api';
import { useAuthStore } from '../state/app-state';
import { getAuthClient } from '../lib/auth-client';
import { returnSelection } from '../lib/return-selection';
import { formatCatalogPrice } from '../lib/catalog';
import { useTheme } from '../theme/theme-provider';
import { AppText } from '../theme/typography';
import { Button, Notice, Field } from './ui';
import { Surface, SectionHeading } from './store-layout';
import { QuantityStepper } from './design-primitives';
import { CustomerExchange } from './customer-exchange';

const partialEnabled = process.env.EXPO_PUBLIC_OVERBACK_PARTIAL_RETURNS_ENABLED === 'true';
const labels = {
  requested: 'بانتظار المراجعة',
  approved: 'بانتظار استلام المنتجات',
  rejected: 'مرفوض',
  received: 'بانتظار استرداد المبلغ',
  refunded: 'تم استرداد المبلغ',
};
type Props = { userId: string; orderId: string; products: string; onReplacement: (id: string) => void };
type Submission = { reason: string; lines?: { variant_id: string; quantity: number }[] };

export function OrderReturn({ userId, orderId, products, onReplacement }: Props) {
  const { colors } = useTheme(),
    qc = useQueryClient(),
    lock = useRef(false);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [mode, setMode] = useState<'full' | 'partial' | null>(null);
  const [reason, setReason] = useState(''),
    [counts, setCounts] = useState<Record<string, number>>({});
  const [pending, setPending] = useState<Submission | null>(null);
  const [rejected, setRejected] = useState(false);
  const partial = mode === 'partial';
  const key = ['own-returns', userId, orderId] as const;
  const guard = () => {
    if (useAuthStore.getState().session?.user.id !== userId) throw Error('session changed');
  };
  const summary = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => {
      guard();
      const result = await loadMyReturnSummaries(getAuthClient(), [orderId], signal);
      guard();
      if (result.length !== 1 || result[0].order_id !== orderId) throw Error('return summary unavailable');
      return result[0];
    },
    gcTime: 0,
    staleTime: 0,
    refetchInterval: (q) =>
      ['requested', 'approved', 'received'].includes(q.state.data?.status ?? '') ? 30000 : false,
    refetchIntervalInBackground: false,
  });
  const options = useQuery({
    queryKey: ['own-partial-options', userId, orderId],
    enabled: partialEnabled && partial && !pending && !summary.data?.status,
    queryFn: async ({ signal }) => {
      guard();
      const result = await loadMyPartialOptions(getAuthClient(), orderId, signal);
      guard();
      return result;
    },
    gcTime: 0,
    staleTime: 0,
  });
  function reset() {
    setRejected(false);
    setMode(null);
    setPending(null);
    setReason('');
    setCounts({});
  }
  const submit = useMutation({
    mutationKey: ['own-return-submit', userId, orderId],
    mutationFn: async (input: Submission) => {
      guard();
      const client = getAuthClient();
      const id = input.lines
        ? await requestMyPartialReturn(client, orderId, input.reason, input.lines)
        : await requestMyReturn(client, orderId, input.reason);
      guard();
      return id;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: key });
      reset();
    },
    onError: async (error, input) => {
      // A definite policy rejection permits editing. An interrupted response must keep the same payload.
      if (error && typeof error === 'object' && 'code' in error && error.code === '22023') {
        setPending(null);
        setRejected(true);
        if (partial) await options.refetch();
      } else setPending(input);
      await summary.refetch();
    },
    onSettled: () => {
      lock.current = false;
    },
    retry: false,
    gcTime: 0,
  });
  const r = summary.data;
  const selection = partial ? returnSelection(options.data ?? [], counts, products) : null;
  const busy = submit.isPending || summary.isFetching;
  const canSubmit =
    !busy &&
    (pending ||
      (reason.trim().length >= 3 &&
        (partial ? selection?.valid && options.isSuccess && !options.isFetching : r?.eligible)));
  function send() {
    if (lock.current || !canSubmit) return;
    lock.current = true;
    setRejected(false);
    submit.mutate(pending ?? { reason: reason.trim(), lines: partial ? selection!.lines : undefined });
  }
  function form() {
    if (!r && summary.isPending) return <Notice>جارٍ التحقق من سياسة الإرجاع…</Notice>;
    if (!r || summary.isError)
      return (
        <Button label="إعادة تحميل حالة الإرجاع" variant="secondary" onPress={() => void summary.refetch()} />
      );
    if (r.status)
      return (
        <>
          <Notice>
            {'المرتجع: ' + labels[r.status] + ' — ' + formatCatalogPrice(r.refund_amount!, r.currency_code)}
          </Notice>
          {r.review_note && <Notice>{r.review_note}</Notice>}
        </>
      );
    if (!mode)
      return (
        <>
          {r.eligible && (
            <Button
              label="طلب إرجاع كامل"
              variant="secondary"
              disabled={busy}
              onPress={() => setMode('full')}
            />
          )}
          {partialEnabled && (
            <Button
              label="طلب إرجاع جزئي"
              variant="secondary"
              disabled={busy}
              onPress={() => setMode('partial')}
            />
          )}
          {!r.eligible && !partialEnabled && (
            <Notice>هذا الطلب غير مؤهل للإرجاع الكامل وفق السياسة الحالية.</Notice>
          )}
        </>
      );
    return (
      <>
        {rejected && (
          <Notice tone="warning">تعذر قبول الإرجاع. راجع الكميات والسياسة قبل المحاولة من جديد.</Notice>
        )}
        {partial ? (
          options.isPending ? (
            <Notice>جارٍ تحميل المنتجات المؤهلة…</Notice>
          ) : options.isError ? (
            <Button label="إعادة تحميل المنتجات" variant="secondary" onPress={() => void options.refetch()} />
          ) : !options.data.length ? (
            <Notice>لا توجد منتجات مؤهلة للإرجاع الجزئي وفق السياسة الحالية.</Notice>
          ) : (
            <>
              <Notice>اختر القطع التي تريد إرجاعها. يُسمح بطلب إرجاع واحد فقط لهذا الطلب.</Notice>
              {options.data.map((line) => (
                <View
                  key={line.variant_id}
                  className="gap-2 rounded-xl border p-3"
                  style={{ borderColor: colors.border }}
                >
                  <AppText className="text-right font-bold" style={{ color: colors.text }}>
                    {line.product_name + ' · ' + line.variant_name}
                  </AppText>
                  <AppText className="text-right text-sm" style={{ color: colors.muted }}>
                    {'الكمية المتاحة ' +
                      line.quantity +
                      ' · سعر القطعة ' +
                      formatCatalogPrice(line.unit_display, r.currency_code)}
                  </AppText>
                  <QuantityStepper
                    min={0}
                    max={line.quantity}
                    value={counts[line.variant_id] ?? 0}
                    disabled={submit.isPending || !!pending}
                    onChange={(quantity) => setCounts((prev) => ({ ...prev, [line.variant_id]: quantity }))}
                  />
                </View>
              ))}
              {!selection ? (
                <Notice tone="warning">تغيرت الكميات المتاحة. ارجع وأعد اختيار المنتجات.</Notice>
              ) : selection.lines.length === 0 ? (
                <Notice>اختر قطعة واحدة على الأقل.</Notice>
              ) : !selection.valid ? (
                <Notice tone="warning">لإرجاع كل المنتجات، ارجع واختر الإرجاع الكامل إن كان متاحًا.</Notice>
              ) : (
                <Notice tone="info">
                  {'المبلغ المتوقع ' +
                    formatCatalogPrice(selection.amount, r.currency_code) +
                    ' دون رسوم التوصيل.'}
                </Notice>
              )}
            </>
          )
        ) : r.eligible ? (
          <Notice>
            {'المبلغ المتوقع ' +
              formatCatalogPrice(r.refund_amount!, r.currency_code) +
              ' بعد الفحص والاعتماد.'}
          </Notice>
        ) : (
          <Notice>تغيّرت أهلية الإرجاع الكامل. حدّث حالة الطلب.</Notice>
        )}
        {pending && <Notice tone="warning">لم نتأكد من التسجيل. حدّث الحالة أو أعد إرسال الطلب نفسه.</Notice>}
        {(pending || !partial || !!options.data?.length) && (
          <>
            <Field
              label="سبب الإرجاع"
              value={reason}
              onChangeText={setReason}
              maxLength={500}
              multiline
              editable={!submit.isPending && !pending}
            />
            <Button
              label={
                pending ? 'إعادة إرسال الطلب نفسه' : partial ? 'تأكيد الإرجاع الجزئي' : 'تأكيد الإرجاع الكامل'
              }
              disabled={!canSubmit}
              busy={submit.isPending}
              onPress={send}
            />
          </>
        )}
        {pending ? (
          <Button
            label="تحديث حالة الإرجاع"
            variant="outline"
            busy={summary.isFetching}
            onPress={() => void summary.refetch()}
          />
        ) : (
          <Button label="رجوع" variant="secondary" disabled={submit.isPending} onPress={reset} />
        )}
      </>
    );
  }
  return (
    <>
      {process.env.EXPO_PUBLIC_OVERBACK_EXCHANGES_ENABLED === 'true' && (
        <CustomerExchange
          open={exchangeOpen}
          setOpen={setExchangeOpen}
          userId={userId}
          orderId={orderId}
          eligible={!busy && !summary.isError && !mode && !!r?.eligible}
          onReplacement={onReplacement}
        />
      )}
      {!exchangeOpen && (
        <Surface>
          <SectionHeading title="الإرجاع" />
          {form()}
        </Surface>
      )}
    </>
  );
}
