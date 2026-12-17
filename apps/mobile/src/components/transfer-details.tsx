import { operationId } from '../lib/operation-id';
import { copyTransferText, transferClipboardAvailable } from '../lib/transfer-clipboard';
import { TransferCorrection, SubmittedNotice } from './transfer-correction';
import { useState, useRef } from 'react';
import { Platform, View } from 'react-native';
import { Icon } from './icons';
import { useTheme } from '../theme/theme-provider';
import { AppText } from '../theme/typography';
import { AmountRow } from './commerce-primitives';
import { StatusBadge } from './design-primitives';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  loadTransfer,
  submitTransfer,
  receiptPresent,
  transferKeys,
  orderKeys,
  loadReceiptDraft,
  reserveReceiptReplacement,
  submitTransferReceipt,
} from '@overback/api';
import { getAuthClient } from '../lib/auth-client';
import { useAuthStore } from '../state/app-state';
import { formatCatalogPrice } from '../lib/catalog';
import { checkoutTestEnabled, nativeTransferTestEnabled } from '../lib/checkout-config';
import { Surface } from './store-layout';
import { Button, Field, Notice } from './ui';
import { ReceiptPicker } from './receipt-picker';
import { PaymentLogo } from './payment-logo';
const replacementEnabled = process.env.EXPO_PUBLIC_OVERBACK_RECEIPT_REPLACEMENTS_ENABLED === 'true';

const labels = {
  awaiting_proof: 'بانتظار الإيصال',
  submitted: 'بانتظار مراجعة التحويل',
  verified: 'تم التحقق من وصول المبلغ',
  rejected: 'مرفوض — راجع الإدارة',
} as const;
export function TransferDetails({
  userId,
  orderId,
  onSupport,
  closed = false,
}: {
  closed?: boolean;
  userId: string;
  orderId: string;
  onSupport?: () => void;
}) {
  const { colors } = useTheme(),
    qc = useQueryClient(),
    [reference, setReference] = useState(''),
    [uploaded, setUploaded] = useState(false),
    [uploading, setUploading] = useState(false),
    [replacing, setReplacing] = useState(false),
    [copyStatus, setCopyStatus] = useState('');
  const submitting = useRef(false),
    attempt = useRef<{ expected: string; operation: string } | null>(null);
  const assertSession = () => {
    if (useAuthStore.getState().session?.user.id !== userId) throw Error('session changed');
  };
  const q = useQuery({
    refetchInterval: closed ? false : 15000,
    refetchIntervalInBackground: false,
    queryKey: transferKeys.own(userId, orderId),
    queryFn: async ({ signal }) => {
      assertSession();
      const data = await loadTransfer(getAuthClient(), orderId, signal);
      assertSession();
      return data;
    },
    gcTime: 0,
    staleTime: 0,
  });
  const allowed = !closed && checkoutTestEnabled && (Platform.OS === 'web' || nativeTransferTestEnabled);
  const proofKey = [...transferKeys.own(userId, orderId), 'receipt-present'] as const;
  const proof = useQuery({
    queryKey: proofKey,
    enabled: !replacementEnabled && allowed && q.data?.status === 'awaiting_proof',
    queryFn: async ({ signal }) => {
      assertSession();
      const result = await receiptPresent(getAuthClient(), orderId, signal);
      assertSession();
      return result;
    },
    gcTime: 0,
    staleTime: 0,
  });
  const draftKey = [...transferKeys.own(userId, orderId), 'receipt-draft'] as const;
  const draft = useQuery({
    queryKey: draftKey,
    enabled: replacementEnabled && allowed && q.data?.status === 'awaiting_proof',
    queryFn: async ({ signal }) => {
      assertSession();
      const result = await loadReceiptDraft(getAuthClient(), userId, orderId, signal);
      assertSession();
      return result;
    },
    gcTime: 0,
    staleTime: 0,
  });
  const selectedPath = draft.data?.path ?? null,
    present = replacementEnabled ? !!selectedPath : uploaded || proof.data === true;
  const receiptQuery = replacementEnabled ? draft : proof;
  const assertOwner = () => {
    if (!allowed || useAuthStore.getState().session?.user.id !== userId) throw Error('transfer unavailable');
  };
  const upload = useMutation({
    mutationKey: ['receipt-upload', userId, orderId],
    gcTime: 0,
    retry: false,
    mutationFn: async ({ bytes, mime }: { bytes: ArrayBuffer; mime: string }) => {
      assertOwner();
      let path = orderId + '/receipt';
      const client = getAuthClient();
      if (replacementEnabled) {
        if (!draft.isSuccess || draft.isFetching || draft.data.status !== 'awaiting_proof')
          throw Error('draft unavailable');
        if (selectedPath) {
          if (!replacing) throw Error('replacement not selected');
          if (attempt.current?.expected !== selectedPath)
            attempt.current = { expected: selectedPath, operation: operationId() };
          path = await reserveReceiptReplacement(
            client,
            userId,
            orderId,
            selectedPath,
            attempt.current.operation,
          );
        }
      }
      assertOwner();
      const { error } = await client.storage
        .from('payment-receipts')
        .upload(path, bytes, { contentType: mime, upsert: false });
      assertOwner();
      if (replacementEnabled) {
        // An ambiguous upload is never claimed as our new image. Read the authoritative
        // draft and require the customer to confirm the current image version again.
        const latest = await loadReceiptDraft(client, userId, orderId);
        assertOwner();
        qc.setQueryData(draftKey, latest);
        if (error || latest.path !== path) throw Error('upload not confirmed');
      } else if (error && !(await receiptPresent(client, orderId))) throw error;
      return true;
    },
    onSuccess: () => {
      assertOwner();
      setUploaded(true);
      setReplacing(false);
      attempt.current = null;
      if (!replacementEnabled) qc.setQueryData(proofKey, true);
    },
    onError: async () => {
      if (replacementEnabled && useAuthStore.getState().session?.user.id === userId) {
        setReplacing(false);
        await qc.invalidateQueries({ queryKey: draftKey });
      }
    },
  });
  const submit = useMutation({
    mutationFn: () => {
      assertOwner();
      if (replacementEnabled) {
        if (
          !selectedPath ||
          !draft.isSuccess ||
          draft.isFetching ||
          draft.data.status !== 'awaiting_proof' ||
          replacing
        )
          throw Error('receipt draft unavailable');
        return submitTransferReceipt(getAuthClient(), userId, orderId, reference, selectedPath);
      }
      return submitTransfer(getAuthClient(), orderId, reference);
    },
    onSuccess: async () => {
      setReference('');
      setReplacing(false);
      await Promise.all([
        qc.invalidateQueries({ queryKey: transferKeys.own(userId, orderId) }),
        qc.invalidateQueries({ queryKey: orderKeys.own(userId) }),
      ]);
    },
    onError: async () => {
      if (replacementEnabled && useAuthStore.getState().session?.user.id === userId)
        await qc.invalidateQueries({ queryKey: draftKey });
    },
    onSettled: () => {
      submitting.current = false;
    },
    gcTime: 0,
  });
  if (q.isPending) return <Notice>جارٍ تحميل تفاصيل التحويل…</Notice>;
  if (q.isError || !q.data)
    return (
      <Surface>
        <Notice tone="warning">
          تعذر التحقق من تفاصيل التحويل. لا ترسل أي مبلغ قبل التأكد من حالة الطلب.
        </Notice>
        <Button label="إعادة تحميل التحويل" variant="secondary" onPress={() => void q.refetch()} />
        {onSupport && <Button label="طلب مساعدة" variant="ghost" onPress={onSupport} />}
      </Surface>
    );
  const t = q.data,
    deadline = Date.parse(t.proof_due_at);
  if (closed)
    return (
      <Surface>
        <Notice>هذا الطلب مغلق. لا ترسل أي مبلغ إضافي.</Notice>
        <AmountRow label="جهة التحويل" value={t.destination_snapshot.provider} />
        {t.status === 'verified' && t.verified_amount !== null && (
          <AmountRow
            label="الحوالة الأصلية المعتمدة"
            value={formatCatalogPrice(t.verified_amount, t.currency_code)}
          />
        )}
        {t.customer_reference && <Notice>{'مرجع التحويل: ' + t.customer_reference}</Notice>}
        {t.status === 'rejected' && <Notice tone="warning">لم يُعتمد التحويل.</Notice>}
        {t.review_note && <Notice>{t.review_note}</Notice>}
        {onSupport && <Button label="طلب مساعدة بخصوص التحويل" variant="outline" onPress={onSupport} />}
      </Surface>
    );
  const copy = async (value: string) => {
    setCopyStatus((await copyTransferText(value)) ? 'تم النسخ' : 'حدد النص لنسخه يدوياً.');
  };
  return (
    <View className="gap-4">
      <View className="rounded-2xl p-4 gap-3" style={{ backgroundColor: colors.surface }}>
        <View className="flex-row-reverse items-center gap-3">
          <PaymentLogo path={t.destination_snapshot.logo_path} provider={t.destination_snapshot.provider} />
          <View style={{ flex: 1, gap: 6 }}>
            <AppText style={{ color: colors.text, fontSize: 16, fontWeight: '700', textAlign: 'right' }}>
              {t.destination_snapshot.provider}
            </AppText>
            <StatusBadge
              label={labels[t.status]}
              tone={t.status === 'verified' ? 'success' : t.status === 'rejected' ? 'danger' : 'warning'}
            />
          </View>
        </View>
        {t.status === 'awaiting_proof' && (
          <>
            <View
              className="items-center rounded-xl p-4 gap-1"
              style={{ backgroundColor: colors.background }}
            >
              <AppText style={{ color: colors.muted }}>المبلغ المطلوب تحويله</AppText>
              <AppText selectable style={{ color: colors.link, fontSize: 26, fontWeight: '700' }}>
                {formatCatalogPrice(t.expected_amount, t.currency_code)}
              </AppText>
              {transferClipboardAvailable && (
                <Button
                  label="نسخ المبلغ"
                  size="compact"
                  variant="ghost"
                  onPress={() => void copy(t.expected_amount)}
                />
              )}
            </View>
            <View className="gap-3 p-3 rounded-xl" style={{ backgroundColor: colors.background }}>
              <AmountRow label="المستفيد" value={t.destination_snapshot.beneficiary} />
              <AppText style={{ textAlign: 'right', color: colors.muted }}>رقم الحساب</AppText>
              <View className="rounded-lg p-3" style={{ backgroundColor: colors.surface }}>
                <AppText
                  selectable
                  style={{
                    color: colors.text,
                    fontSize: 20,
                    fontWeight: '700',
                    textAlign: 'left',
                    writingDirection: 'ltr',
                  }}
                >
                  {t.destination_snapshot.account_number}
                </AppText>
                {transferClipboardAvailable && (
                  <Button
                    label="نسخ رقم الحساب"
                    size="compact"
                    variant="ghost"
                    onPress={() => void copy(t.destination_snapshot.account_number)}
                  />
                )}
              </View>
              {!!copyStatus && (
                <AppText
                  accessibilityLiveRegion="polite"
                  className="text-right text-xs"
                  style={{ color: colors.muted }}
                >
                  {copyStatus}
                </AppText>
              )}
              {!transferClipboardAvailable && (
                <AppText className="text-right text-xs" style={{ color: colors.muted }}>
                  اضغط مطولاً على الرقم أو المبلغ لنسخه.
                </AppText>
              )}
              {!!t.destination_snapshot.instructions && (
                <AppText style={{ color: colors.muted, textAlign: 'right' }}>
                  {t.destination_snapshot.instructions}
                </AppText>
              )}
              <AppText style={{ color: colors.muted, textAlign: 'right', fontSize: 13 }}>
                مهلة الإيصال: {new Date(deadline).toLocaleString('ar-YE', { timeZone: 'Asia/Aden' })}
              </AppText>
            </View>
            <Notice>هذه نسخة اختبارية؛ لا تحول أموالاً حقيقية. يجب مطابقة المبلغ والعملة مع الطلب.</Notice>
            {allowed ? (
              <>
                <View className="flex-row-reverse items-center gap-2">
                  <Icon name="receipt" size={22} color={colors.link} />
                  <AppText
                    style={{ fontSize: 16, fontWeight: '700', color: colors.text, textAlign: 'right' }}
                  >
                    إرفاق إيصال التحويل
                  </AppText>
                </View>
                {receiptQuery.isPending && <Notice>جارٍ التحقق من وجود إيصال سابق…</Notice>}
                {receiptQuery.isError && (
                  <Button
                    label="إعادة التحقق من الإيصال"
                    variant="secondary"
                    disabled={uploading || submit.isPending}
                    onPress={() => void receiptQuery.refetch()}
                  />
                )}
                {deadline > Date.now() && (!present || replacing) && receiptQuery.isSuccess && (
                  <ReceiptPicker
                    key={userId + ':' + orderId}
                    disabled={submit.isPending || receiptQuery.isFetching}
                    onBusy={setUploading}
                    onFile={async (bytes, mime) => {
                      try {
                        await upload.mutateAsync({ bytes, mime });
                      } finally {
                        upload.reset();
                      }
                    }}
                  />
                )}
                {!present && receiptQuery.isSuccess && deadline <= Date.now() && (
                  <Notice>انتهت مهلة رفع الإيصال. تواصل مع الإدارة إذا كنت قد حولت المبلغ.</Notice>
                )}
                {present && (
                  <Notice>
                    {replacementEnabled
                      ? 'تم رفع ' +
                        (selectedPath === orderId + '/receipt'
                          ? 'الصورة الأصلية'
                          : 'النسخة البديلة ' + selectedPath?.slice(-1)) +
                        '. سيتم إرسال النسخة الأحدث للمراجعة.'
                      : 'تم رفع الصورة. أدخل مرجع التحويل وأرسل الإيصال للمراجعة.'}
                  </Notice>
                )}
                {replacementEnabled && present && deadline > Date.now() && receiptQuery.isSuccess && (
                  <>
                    {replacing ? (
                      <Button
                        label="إلغاء الاستبدال"
                        variant="ghost"
                        disabled={uploading || submit.isPending}
                        onPress={() => setReplacing(false)}
                      />
                    ) : (
                      <Button
                        label="استبدال صورة الإيصال"
                        icon="upload"
                        variant="secondary"
                        disabled={
                          uploading ||
                          submit.isPending ||
                          draft.isFetching ||
                          (!draft.data?.remaining && attempt.current?.expected !== selectedPath)
                        }
                        onPress={() => setReplacing(true)}
                      />
                    )}
                    <Notice>{'عدد محاولات الاستبدال المتبقية: ' + (draft.data?.remaining ?? 0)}</Notice>
                  </>
                )}
                <Field
                  label="مرجع التحويل (مطلوب)"
                  value={reference}
                  onChangeText={setReference}
                  maxLength={120}
                  editable={!submit.isPending && !uploading}
                />
                <Button
                  label="إرسال إثبات الدفع"
                  icon="check"
                  disabled={
                    q.isFetching ||
                    q.fetchStatus === 'paused' ||
                    !reference.trim() ||
                    uploading ||
                    !present ||
                    replacing ||
                    (replacementEnabled &&
                      (!draft.isSuccess || draft.isFetching || draft.data?.status !== 'awaiting_proof'))
                  }
                  busy={submit.isPending}
                  onPress={() => {
                    if (
                      q.isFetching ||
                      q.fetchStatus === 'paused' ||
                      submitting.current ||
                      submit.isPending ||
                      upload.isPending ||
                      uploading ||
                      replacing ||
                      !present ||
                      !reference.trim()
                    )
                      return;
                    submitting.current = true;
                    submit.mutate();
                  }}
                />
                {submit.isError && (
                  <Notice>
                    تعذر تقديم الإيصال. تحقق من رفع الصورة ومرجع التحويل. إذا رُفعت الصورة سابقاً فلا يلزم
                    رفعها مجدداً.
                  </Notice>
                )}
              </>
            ) : (
              <Notice>إرسال الإيصال غير مفعّل على هذه النسخة.</Notice>
            )}
          </>
        )}
        {t.status === 'submitted' &&
          (allowed &&
          replacementEnabled &&
          process.env.EXPO_PUBLIC_OVERBACK_TRANSFER_CORRECTION_ENABLED === 'true' ? (
            <TransferCorrection
              key={userId + ':' + orderId}
              userId={userId}
              orderId={orderId}
              onChanged={() => void q.refetch()}
            />
          ) : (
            <SubmittedNotice />
          ))}
        {t.status === 'rejected' && (
          <Notice tone="warning">
            لم يُعتمد التحويل. راجع سبب الرفض وتواصل مع الإدارة قبل إجراء أي تحويل جديد.
          </Notice>
        )}
        {t.status === 'verified' && (
          <>
            <Notice tone="success">تم اعتماد التحويل لهذا الطلب.</Notice>
            {t.verified_amount !== null && (
              <AmountRow
                label="المبلغ المعتمد"
                value={formatCatalogPrice(t.verified_amount, t.currency_code)}
              />
            )}
          </>
        )}
        {t.customer_reference && (
          <Notice>
            {(t.status === 'submitted' ? 'آخر مرجع أُرسل للمراجعة ' : 'مرجع التحويل ') + t.customer_reference}
          </Notice>
        )}
        {t.review_note && <Notice>{t.review_note}</Notice>}
        {onSupport &&
          (t.status === 'submitted' ||
            t.status === 'rejected' ||
            (t.status === 'awaiting_proof' && deadline <= Date.now())) && (
            <Button label="طلب مساعدة بخصوص التحويل" variant="outline" onPress={onSupport} />
          )}
        <Button
          label="تحديث حالة التحويل"
          variant="ghost"
          disabled={submit.isPending || uploading}
          onPress={() => {
            void q.refetch();
            if (allowed && t.status === 'awaiting_proof') void receiptQuery.refetch();
          }}
        />
      </View>
    </View>
  );
}
