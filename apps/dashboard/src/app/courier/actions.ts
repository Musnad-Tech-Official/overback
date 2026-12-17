'use server';
import { redirect } from 'next/navigation';
import { serverAuth, hasAuthConfig } from '../../lib/server-auth';
import { resolveStaffAccess } from '../../lib/staff-access';
import { collectionAmount } from '../../lib/courier-workspace';
import { deliveryInputSchema } from '@overback/validation';
import { recordDelivery } from '@overback/api';
export async function updateDelivery(form: FormData) {
  if (!hasAuthConfig()) redirect('/');
  const client = await serverAuth(),
    access = await resolveStaffAccess(client);
  if (access.kind !== 'allowed' || access.role !== 'courier') redirect('/');
  const url = '/courier';
  if (process.env.OVERBACK_DISPATCH_TEST_ENABLED !== 'true') redirect(url + '?result=disabled');
  const parsed = deliveryInputSchema.safeParse({
    order_id: form.get('order_id'),
    outcome: form.get('outcome'),
    amount: collectionAmount(String(form.get('amount') ?? '')),
    note: form.get('note'),
  });
  if (!parsed.success || form.get('confirmed') !== 'yes') redirect(url + '?result=invalid');
  let result = 'failed';
  try {
    if ((await recordDelivery(client, parsed.data)) === parsed.data.outcome) result = 'saved';
  } catch (e) {
    const code = typeof e === 'object' && e !== null && 'message' in e ? e.message : '';
    if (code === 'collection_mismatch') result = 'amount-mismatch';
    else if (code === 'delivery_conflict' || code === 'invalid_order_state') result = 'state-changed';
    else if (code === 'payment_not_verified') result = 'payment-pending';
    else if (code === 'delivery_dispatch_journal_required' || code === 'delivery_advance_journal_required')
      result = 'journal-required';
  }
  redirect(url + '?result=' + result + '&view=' + (result === 'saved' ? 'history' : 'tasks'));
}
