import type { loadTransferQueue } from '@overback/api';
import { isOrderReceiptPath } from '@overback/validation';

export type Transfer = Awaited<ReturnType<typeof loadTransferQueue>>['rows'][number];
type Proof =
  | { state: 'awaiting' | 'original' }
  | { state: 'corrected' | 'pending'; note: string; due: string };

export function reviewSnapshot(
  transfer: Pick<Transfer, 'order_id' | 'status' | 'receipt_path'>,
  raw: unknown,
): Proof | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const { state, path, note, due_at } = raw as Record<string, unknown>;
  if (path !== transfer.receipt_path) return null;
  if (transfer.status === 'awaiting_proof' && path === null && state === 'awaiting') return { state };
  if (transfer.status !== 'submitted' || !isOrderReceiptPath(transfer.order_id, path)) return null;
  if (state === 'original' && note === null && due_at === null) return { state };
  if (
    (state === 'pending' || state === 'corrected') &&
    typeof note === 'string' &&
    note.trim().length >= 3 &&
    note.length <= 500 &&
    typeof due_at === 'string' &&
    Number.isFinite(Date.parse(due_at))
  ) {
    return { state, note, due: due_at };
  }
  return null;
}

export async function loadReviewProofs(client: Parameters<typeof loadTransferQueue>[0], rows: Transfer[]) {
  const ids = rows
    .filter((t) => t.status === 'submitted' || t.status === 'awaiting_proof')
    .map((t) => t.order_id);
  if (!ids.length) return {};
  try {
    const { data, error } = await client.rpc('overback_review_proofs', { p_orders: ids });
    if (!error && data && typeof data === 'object' && !Array.isArray(data))
      return data as Record<string, unknown>;
  } catch {}
  return {};
}
