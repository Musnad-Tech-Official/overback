import type {SupabaseClient} from '@supabase/supabase-js';

type TransferState = 'verified' | 'submitted' | 'awaiting_proof' | 'rejected';

// Sales needs a decision, never the receipt or bank details.
export async function salesConfirmation(client: SupabaseClient, orderId: string): Promise<boolean | null> {
  const {data, error} = await client.from('customer_orders')
    .select('overback_can_confirm').eq('id', orderId).single();
  if (error || typeof data?.overback_can_confirm !== 'boolean') return null;
  return data.overback_can_confirm;
}

export function transferDecision(review: TransferState | undefined, eligible: boolean | null) {
  if (review === 'verified' || (!review && eligible === true)) {
    return {allowed: true, message: 'تم اعتماد التحويل. يمكنك تأكيد الطلب.'};
  }
  const message = review === 'awaiting_proof' ? 'بانتظار إرسال العميل الإيصال للمراجعة.'
    : review === 'submitted' ? 'الإيصال مرسل. يجب اعتماد التحويل أولاً.'
    : review === 'rejected' ? 'تم رفض التحويل.'
    : eligible === false ? 'بانتظار اعتماد قسم المدفوعات. حدّث الصفحة بعد الاعتماد.'
    : 'تعذر التحقق من اعتماد التحويل. حدّث الصفحة أو راجع مسؤول المدفوعات.';
  return {allowed: false, message};
}
