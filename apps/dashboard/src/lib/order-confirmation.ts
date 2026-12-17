import type { SupabaseClient } from '@supabase/supabase-js';

import { loadOrders } from '@overback/api';

// A missing computed column is different from a failed permission check.
// Never infer transfer approval, filter a page after pagination, or load payment data here.
export async function loadStaffOrders(
  client: SupabaseClient,
  options: Omit<Parameters<typeof loadOrders>[1], 'userId'>,
) {
  try {
    return { data: await loadOrders(client, options), pendingOnly: false };
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
    if (!options.confirmable || options.orderId || (code !== '42703' && code !== 'PGRST204')) throw error;
    const data = await loadOrders(client, { ...options, confirmable: false, status: 'pending_confirmation' });
    return { data, pendingOnly: true };
  }
}

export async function confirmationTask(client: SupabaseClient) {
  const query = () =>
    client
      .from('customer_orders')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'pending_confirmation');
  const ready = await query().eq('overback_can_confirm', true);
  if (!ready.error && ready.count !== null) return { status: 'confirmable', count: ready.count } as const;
  // HEAD responses omit the error body. A second count is only labelled as pending.
  const pending = await query();
  return { status: 'pending_confirmation', count: pending.error ? null : pending.count } as const;
}

type TransferState = 'verified' | 'submitted' | 'awaiting_proof' | 'rejected';

// Sales needs a decision, never the receipt or bank details.
export async function salesConfirmation(client: SupabaseClient, orderId: string): Promise<boolean | null> {
  const { data, error } = await client
    .from('customer_orders')
    .select('overback_can_confirm')
    .eq('id', orderId)
    .single();
  if (error || typeof data?.overback_can_confirm !== 'boolean') return null;
  return data.overback_can_confirm;
}

export function transferDecision(review: TransferState | undefined, eligible: boolean | null) {
  if (review === 'verified' || (!review && eligible === true)) {
    return { allowed: true, message: 'تم اعتماد التحويل. يمكنك تأكيد الطلب.' };
  }
  const message =
    review === 'awaiting_proof'
      ? 'بانتظار إرسال العميل الإيصال للمراجعة.'
      : review === 'submitted'
        ? 'الإيصال مرسل. يجب اعتماد التحويل أولاً.'
        : review === 'rejected'
          ? 'تم رفض التحويل.'
          : eligible === false
            ? 'بانتظار اعتماد قسم المدفوعات. حدّث الصفحة بعد الاعتماد.'
            : 'تعذر التحقق من اعتماد التحويل. حدّث الصفحة أو راجع مسؤول المدفوعات.';
  return { allowed: false, message };
}
