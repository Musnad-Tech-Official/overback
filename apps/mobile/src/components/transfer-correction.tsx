import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { idSchema } from '@overback/validation';
import { getAuthClient } from '../lib/auth-client';
import { useAuthStore } from '../state/app-state';
import { Button, Field, Notice } from './ui';
import { ReceiptPicker } from './receipt-picker';
import { Surface } from './store-layout';
import { operationId } from '../lib/operation-id';
import { correctedPath, parseCorrection } from '../lib/transfer-correction';
export function SubmittedNotice() {
  return (
    <Notice tone="info">
      تم إرسال الإيصال بنجاح. سيُراجع فريق المدفوعات التحويل قبل تأكيد الطلب. لا ترسل حوالة أخرى لهذا الطلب.
    </Notice>
  );
}
export function TransferCorrection({
  userId,
  orderId,
  onChanged,
}: {
  userId: string;
  orderId: string;
  onChanged: () => void;
}) {
  const qc = useQueryClient(),
    key = ['transfer-correction', userId, orderId],
    lock = useRef(false),
    operation = useRef<string | null>(null);
  const [reference, setReference] = useState(''),
    [busy, setBusy] = useState(false),
    [uploading, setUploading] = useState(false),
    [failed, setFailed] = useState(false);
  const assertUser = () => {
    if (useAuthStore.getState().session?.user.id !== userId) throw Error('session changed');
  };
  const query = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => {
      assertUser();
      const { data, error } = await getAuthClient()
        .rpc('overback_transfer_correction_status', { p_order: idSchema.parse(orderId) })
        .abortSignal(signal);
      assertUser();
      if (error) throw error;
      return parseCorrection(orderId, data);
    },
    staleTime: 0,
    gcTime: 0,
    refetchInterval: 15000,
    refetchIntervalInBackground: false,
  });
  const row = query.data,
    hasNew = !!row?.latest_path && row.latest_path !== row.old_path,
    expired = !!row && Date.parse(row.due_at) <= Date.now();
  if (query.isPending) return <Notice>جارٍ التحقق من حالة الإيصال…</Notice>;
  if (query.isError)
    return (
      <Surface>
        <Notice>تعذر التحقق من طلب تصحيح الإيصال.</Notice>
        <Button label="إعادة المحاولة" variant="ghost" onPress={() => void query.refetch()} />
      </Surface>
    );
  if (!row) return <SubmittedNotice />;
  if (row.completed)
    return <Notice tone="success">أرسلنا الإثبات المصحح للمراجعة. لا ترسل حوالة أخرى.</Notice>;
  const due = new Date(row.due_at).toLocaleString('ar-YE', { timeZone: 'Asia/Aden' });
  const unavailable = busy || query.isFetching || query.fetchStatus === 'paused';
  const canChoose = !!operation.current || row.remaining > 0;

  const upload = async (bytes: ArrayBuffer, mime: string) => {
    assertUser();
    if (unavailable || Date.parse(row.due_at) <= Date.now() || hasNew) throw Error('correction unavailable');
    const client = getAuthClient();
    operation.current ??= operationId();
    const { data, error } = await client.rpc('overback_reserve_corrected_receipt', {
      p_order: orderId,
      p_operation: operation.current,
    });
    if (error || !correctedPath(orderId, row.old_path, data)) throw Error('invalid path');
    assertUser();
    const result = await client.storage
      .from('payment-receipts')
      .upload(data, bytes, { contentType: mime, upsert: false });
    assertUser();
    const fresh = await query.refetch();
    if (fresh.isError || fresh.data?.latest_path !== data) throw Error('upload not confirmed');
    if (result.error) throw Error('review previously uploaded image before submission');
  };
  const submit = async () => {
    if (
      lock.current ||
      uploading ||
      !hasNew ||
      Date.parse(row.due_at) <= Date.now() ||
      !reference.trim() ||
      unavailable
    )
      return;
    lock.current = true;
    setBusy(true);
    setFailed(false);
    try {
      assertUser();
      const { data, error } = await getAuthClient().rpc('overback_submit_corrected_receipt', {
        p_order: orderId,
        p_reference: reference.trim(),
        p_path: row.latest_path,
      });
      assertUser();
      if (error || data !== true) throw Error('not confirmed');
      await qc.invalidateQueries({ queryKey: key });
      onChanged();
    } catch {
      setFailed(true);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return (
    <Surface>
      <Notice tone="warning">طلبت الإدارة تصحيح إثبات التحويل: {row.note}</Notice>
      <Notice>لا تحوّل مبلغًا إضافيًا. استخدم إيصال الحوالة السابقة فقط.</Notice>
      {expired ? (
        <Notice>انتهت مهلة التصحيح. تواصل مع خدمة العملاء.</Notice>
      ) : (
        <>
          <Notice tone="info">نهاية المهلة بتوقيت عدن {due}</Notice>
          {!hasNew ? (
            canChoose ? (
              <ReceiptPicker disabled={unavailable} onBusy={setUploading} onFile={upload} />
            ) : (
              <Notice>نفدت محاولات رفع الصورة. تواصل مع خدمة العملاء.</Notice>
            )
          ) : (
            <>
              <Notice>تم رفع الصورة الجديدة. أدخل مرجع التحويل لإرسالها للمراجعة.</Notice>
              <Field
                label="مرجع التحويل الصحيح"
                value={reference}
                onChangeText={(v) => {
                  setReference(v);
                  setFailed(false);
                }}
                maxLength={120}
                editable={!busy && !uploading}
              />
              <Button
                label="إعادة إرسال الإثبات"
                busy={busy}
                disabled={!reference.trim() || uploading || unavailable}
                onPress={() => void submit()}
              />
              {failed && <Notice>تعذر تأكيد التصحيح. حدّث حالة الطلب وأعد المحاولة.</Notice>}
            </>
          )}
        </>
      )}
    </Surface>
  );
}
