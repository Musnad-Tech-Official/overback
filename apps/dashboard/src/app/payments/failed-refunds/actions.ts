'use server';
import { redirect } from 'next/navigation';
import { serverAuth, hasAuthConfig } from '../../../lib/server-auth';
import { resolveStaffAccess } from '../../../lib/staff-access';
import { recordFailedPrepaidRefund, cancelVerifiedPrepaid } from '@overback/api';
import { returnFailure } from '../../../lib/return-feedback';

import { idSchema, posPageSchema } from '@overback/validation';
const path = '/payments/failed-refunds';
async function paymentClient() {
  if (!hasAuthConfig() || process.env.OVERBACK_FAILED_PREPAID_REFUNDS_ENABLED !== 'true')
    redirect('/payments');
  const client = await serverAuth(),
    access = await resolveStaffAccess(client);
  if (access.kind !== 'allowed' || !['owner', 'admin', 'accountant'].includes(access.role)) redirect('/');
  return client;
}
function field(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === 'string' ? value.trim() : '';
}
export async function recordRefund(page: number, form: FormData) {
  const client = await paymentClient();
  const order = idSchema.safeParse(field(form, 'order')).data;
  const account = idSchema.safeParse(field(form, 'account')).data;
  const reference = field(form, 'reference'),
    note = field(form, 'note');
  const back = path + '?page=' + (posPageSchema.safeParse(page).data ?? 0);
  if (
    !order ||
    !account ||
    form.get('confirmed') !== 'yes' ||
    reference.length < 3 ||
    reference.length > 120 ||
    note.length < 3 ||
    note.length > 500
  )
    redirect(back + '&failure=check-input');
  try {
    await recordFailedPrepaidRefund(client, order, account, reference, note);
  } catch (e) {
    redirect(back + '&failure=' + returnFailure(e));
  }
  redirect(back + '&focus=' + order);
}
export async function cancelPaidOrder(form: FormData) {
  const client = await paymentClient();
  const order = idSchema.safeParse(field(form, 'order')).data;
  const note = field(form, 'note');
  if (!order || form.get('confirmed') !== 'yes' || note.length < 3 || note.length > 500)
    redirect(path + '?failure=check-input');
  try {
    await cancelVerifiedPrepaid(client, order, note);
  } catch (e) {
    redirect(path + '?order=' + order + '&failure=' + returnFailure(e));
  }
  redirect(path + '?focus=' + order);
}
