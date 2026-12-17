import { useRef, useState } from 'react';
import { Surface } from './store-layout';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { loadExchanges, requestExchange } from '@overback/api';
import { exchangeTextSchema } from '@overback/validation';
import { getAuthClient } from '../lib/auth-client';
import { useAuthStore } from '../state/app-state';
import { AppText } from '../theme/typography';
import { useTheme } from '../theme/theme-provider';
import { Button, Field, Notice } from './ui';
const labels = {
  requested: 'بانتظار المراجعة',
  approved: 'بانتظار استلام المنتجات',
  rejected: 'مرفوض',
  received: 'بانتظار الاسترداد',
  awaiting_replacement: 'تم الاسترداد — بانتظار الطلب البديل',
  completed: 'تم الاستبدال',
};
export function CustomerExchange({
  userId,
  orderId,
  eligible,
  onReplacement,
  open,
  setOpen,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  userId: string;
  orderId: string;
  eligible: boolean;
  onReplacement: (id: string) => void;
}) {
  const { colors } = useTheme(),
    qc = useQueryClient(),
    lock = useRef(false);
  const [reason, setReason] = useState(''),
    [desired, setDesired] = useState(''),
    [confirm, setConfirm] = useState(false),
    [uncertain, setUncertain] = useState(false);
  const key = ['own-exchange', userId, orderId] as const;
  function guard() {
    if (useAuthStore.getState().session?.user.id !== userId) throw Error('session changed');
  }
  const q = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => {
      guard();
      const r = await loadExchanges(getAuthClient(), userId, orderId, 0, false, signal);
      guard();
      return r;
    },
    gcTime: 0,
    staleTime: 0,
  });
  const mutation = useMutation({
    mutationFn: async () => {
      guard();
      const id = await requestExchange(getAuthClient(), userId, orderId, reason, desired);
      guard();
      return id;
    },
    onSuccess: () => {
      setOpen(false);
      setConfirm(false);
      setUncertain(false);
      setReason('');
      setDesired('');
    },
    onError: () => setUncertain(true),
    onSettled: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: key, exact: true }),
        qc.invalidateQueries({ queryKey: ['own-returns', userId] }),
      ]);
      lock.current = false;
    },
    gcTime: 0,
  });
  const row = q.data?.rows[0],
    valid = exchangeTextSchema.safeParse(reason).success && exchangeTextSchema.safeParse(desired).success;
  if (q.isSuccess && !row && !eligible && !open) return null;
  return (
    <Surface>
      {q.isPending ? (
        <Notice>جارٍ تحميل حالة الاستبدال…</Notice>
      ) : q.isError ? (
        <Button label="إعادة تحميل الاستبدال" variant="outline" onPress={() => void q.refetch()} />
      ) : row ? (
        <>
          <Notice>{'الاستبدال: ' + labels[row.status]}</Notice>
          <AppText style={{ color: colors.text, textAlign: 'right' }}>
            {'البديل المطلوب: ' + row.desired}
          </AppText>
          {row.replacement_order_id && (
            <Button
              label="عرض الطلب البديل"
              variant="outline"
              onPress={() => onReplacement(row.replacement_order_id!)}
            />
          )}
          <Button
            label="تحديث حالة الاستبدال"
            variant="ghost"
            busy={q.isFetching}
            onPress={() => void q.refetch()}
          />
        </>
      ) : eligible || open ? (
        <>
          {!open ? (
            <Button
              label="طلب استبدال كامل"
              variant="outline"
              disabled={q.isFetching || !eligible}
              onPress={() => setOpen(true)}
            />
          ) : (
            <>
              <Notice>
                يبدأ الاستبدال بإرجاع كامل الطلب وفق السياسة. بعد الاسترداد يتم شراء البديل بشكل مستقل؛ لا يتم
                حجز البديل أو تسوية فرق السعر تلقائياً.
              </Notice>
              <Field
                label="سبب الاستبدال"
                value={reason}
                maxLength={500}
                multiline
                editable={!confirm && !mutation.isPending}
                onChangeText={setReason}
              />
              <Field
                label="المنتج البديل المطلوب"
                value={desired}
                maxLength={500}
                multiline
                editable={!confirm && !mutation.isPending}
                onChangeText={setDesired}
              />
              {confirm ? (
                <>
                  <Notice tone="warning">تأكيد إنشاء طلب إرجاع كامل مرتبط بالاستبدال.</Notice>
                  <Button
                    label={uncertain ? 'إعادة إرسال نفس طلب الاستبدال' : 'تأكيد طلب الاستبدال'}
                    disabled={!valid || q.isFetching || (!eligible && !uncertain)}
                    busy={mutation.isPending}
                    onPress={() => {
                      if (lock.current) return;
                      lock.current = true;
                      mutation.mutate();
                    }}
                  />
                  {uncertain ? (
                    <Button
                      label="تحديث الحالة قبل المحاولة"
                      variant="outline"
                      busy={q.isFetching}
                      onPress={() => void q.refetch()}
                    />
                  ) : (
                    <Button
                      label="تراجع"
                      variant="outline"
                      disabled={mutation.isPending}
                      onPress={() => setConfirm(false)}
                    />
                  )}
                </>
              ) : (
                <>
                  <Button
                    label="متابعة طلب الاستبدال"
                    disabled={!valid || !eligible}
                    onPress={() => setConfirm(true)}
                  />
                  <Button
                    label="إلغاء طلب الاستبدال قبل التسجيل"
                    variant="ghost"
                    onPress={() => setOpen(false)}
                  />
                </>
              )}
              {uncertain && (
                <Notice tone="warning">
                  لم نتأكد من تسجيل الطلب. حدّث الحالة أو أعد إرسال البيانات نفسها.
                </Notice>
              )}
            </>
          )}
        </>
      ) : null}
    </Surface>
  );
}
