'use server';
import { redirect } from 'next/navigation';
import { createHash } from 'node:crypto';
import { serverAuth, hasAuthConfig } from '../../lib/server-auth';
import { resolveStaffAccess } from '../../lib/staff-access';
import {
  paymentDestinationInputSchema,
  idSchema,
  transferReviewSchema,
  paymentLogoPathSchema,
  isOrderReceiptPath,
} from '@overback/validation';
import { reviewTransfer } from '@overback/api';
async function authorized() {
  if (!hasAuthConfig()) redirect('/');
  const client = await serverAuth(),
    access = await resolveStaffAccess(client);
  if (access.kind !== 'allowed' || !['owner', 'admin', 'accountant'].includes(access.role)) redirect('/');
  return client;
}
export async function saveDestination(form: FormData) {
  const client = await authorized(),
    id = String(form.get('id') ?? ''),
    active = form.get('active');
  if (active !== 'true' && active !== 'false') redirect('/payments?result=invalid');
  if (!id && active !== 'false') redirect('/payments?new=1&result=requires-account');
  const instructions = String(form.get('instructions') ?? '').trim();
  if (instructions.length > 500) redirect('/payments?result=invalid');
  const logoEnabled = process.env.OVERBACK_PAYMENT_LOGOS_ENABLED === 'true';
  const logo = String(form.get('logo_path') ?? '').trim();
  if (logoEnabled && logo && !paymentLogoPathSchema.safeParse(logo).success)
    redirect('/payments?result=invalid');
  if (logoEnabled && active === 'true' && !logo)
    redirect(
      '/payments?result=requires-logo' +
        (idSchema.safeParse(id).success ? '&edit=' + encodeURIComponent(id) : ''),
    );
  const branding = logoEnabled ? { logo_path: logo || null } : {};
  let ok = false,
    reason = 'failed';
  const failure = (error: { message: string } | null) =>
    error?.message === 'active_destination_requires_account'
      ? 'requires-account'
      : error?.message === 'active_destination_requires_logo'
        ? 'requires-logo'
        : error?.message === 'payment_logo_missing'
          ? 'logo-missing'
          : error?.message === 'destination_account_closed'
            ? 'account-closed'
            : 'failed';
  if (id) {
    if (!idSchema.safeParse(id).success) redirect('/payments?result=invalid');
    const result = await client
      .from('payment_destinations')
      .update({ instructions, active: active === 'true', ...branding })
      .eq('id', id)
      .select('id')
      .maybeSingle();
    ok = !result.error && !!result.data;
    reason = failure(result.error);
  } else {
    const v = paymentDestinationInputSchema.safeParse({
      kind: form.get('kind'),
      provider: form.get('provider'),
      beneficiary: form.get('beneficiary'),
      account_number: form.get('account_number'),
      currency_code: form.get('currency_code'),
      region_id: form.get('region_id') || null,
      instructions,
      active: active === 'true',
      ...branding,
    });
    if (!v.success) redirect('/payments?result=invalid');
    const result = await client.from('payment_destinations').insert(v.data).select('id').single();
    ok = !result.error && !!result.data;
    reason = failure(result.error);
  }
  // Preserve the edit target for actionable database rejections, without serializing bank details into URLs.
  redirect(
    '/payments?result=' + (ok ? 'saved' : reason) + (!ok && id ? '&edit=' + encodeURIComponent(id) : ''),
  );
}
function returnToOrder(form: FormData, result: string) {
  if (form.get('origin') !== 'admin-order') return
  const id = idSchema.safeParse(form.get('order_id'))
  if (id.success) redirect('/admin/orders/' + id.data + '?result=' + result)
}

export async function reviewPayment(form: FormData) {
  const client = await authorized();
  if (form.get('confirmed') !== 'yes') { returnToOrder(form, 'invalid'); redirect('/payments?tab=review&result=invalid'); }
  const v = transferReviewSchema.safeParse({
    action: form.get('action'),
    order_id: form.get('order_id'),
    reference: form.get('reference'),
    amount: form.get('amount'),
    note: form.get('note'),
  });
  if (!v.success) { returnToOrder(form, 'invalid'); redirect('/payments?tab=review&result=invalid'); }
  const hashEnabled = process.env.OVERBACK_RECEIPT_HASH_ENABLED === 'true',
    correctionsEnabled = process.env.OVERBACK_TRANSFER_CORRECTION_ENABLED === 'true';
  let outcome = 'failed';
  try {
    if (correctionsEnabled && !hashEnabled) throw Error('verification_configuration');
    if (v.data.action === 'reject') {
      const { order_id, note } = v.data;
      const state = form.get('reviewed_state'),
        path = form.get('reviewed_path');
      if (
        typeof state !== 'string' ||
        !['awaiting', 'original', 'pending', 'corrected'].includes(state) ||
        (state === 'awaiting' ? path !== '' : !isOrderReceiptPath(order_id, path))
      )
        throw Error('receipt_changed');
      if (correctionsEnabled) {
        const { data, error } = await client.rpc('overback_reject_reviewed_transfer', {
          p_order: order_id,
          p_path: path || null,
          p_state: state,
          p_note: note,
        });
        if (error) throw error;
        if (data === 'rejected') outcome = 'saved';
      } else {
        // No correction contract on the baseline. Never fall back here on an RPC failure.
        const { data, error } = await client
          .from('order_transfers')
          .select('status,receipt_path')
          .eq('order_id', order_id)
          .single();
        if (error) throw error;
        if (
          !data ||
          data.status !== (state === 'awaiting' ? 'awaiting_proof' : 'submitted') ||
          data.receipt_path !== (path || null)
        )
          throw Error('receipt_changed');
        if ((await reviewTransfer(client, v.data)) === 'rejected') outcome = 'saved';
      }
    } else if (hashEnabled) {
      const { data: t, error } = await client
        .from('order_transfers')
        .select('receipt_path')
        .eq('order_id', v.data.order_id)
        .single();
      if (error) throw error;
      const expected = form.get('receipt_path');
      if (!isOrderReceiptPath(v.data.order_id, expected) || t?.receipt_path !== expected)
        throw Error('receipt_changed');
      const path = expected,
        download = await client.storage.from('payment-receipts').download(path);
      if (download.error || !download.data || download.data.size < 1 || download.data.size > 2097152)
        throw Error('receipt unavailable');
      const bytes = Buffer.from(await download.data.arrayBuffer());
      if (
        !(
          (bytes.length >= 8 &&
            bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) ||
          (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) ||
          (bytes.length >= 12 &&
            bytes.toString('ascii', 0, 4) === 'RIFF' &&
            bytes.toString('ascii', 8, 12) === 'WEBP')
        )
      )
        throw Error('invalid image');
      const hash = createHash('sha256').update(bytes).digest('hex');
      const result = await client.rpc('overback_verify_transfer_with_hash', {
        p_order: v.data.order_id,
        p_path: path,
        p_hash: hash,
        p_reference: v.data.reference,
        p_amount: v.data.amount,
        p_note: v.data.note,
      });
      if (result.error) throw result.error;
      if (result.data === 'verified') outcome = 'saved';
    } else {
      const result = await reviewTransfer(client, v.data);
      if (result === 'verified') outcome = 'saved';
    }
  } catch (error) {
    const code = typeof error === 'object' && error !== null && 'message' in error ? error.message : null;
    if (code === 'duplicate_receipt_image') outcome = 'duplicate-image';
    else if (code === 'correction_pending') outcome = 'correction-pending';
    else if (code === 'receipt_changed')
      outcome = v.data.action === 'reject' ? 'review-changed' : 'receipt-changed';
    else if (code === 'receipt_hash_conflict') outcome = 'hash-conflict';
    else if (code === 'verification_configuration' || code === 'receipt_hash_required')
      outcome = 'verification-configuration';
  }
  returnToOrder(form, outcome);
  redirect('/payments?tab=review&order=' + v.data.order_id + '&result=' + outcome);
}

export async function deleteUnusedDestination(form: FormData) {
  const client = await authorized(),
    id = idSchema.safeParse(form.get('id'));
  if (
    process.env.OVERBACK_PAYMENT_DESTINATION_DELETE_ENABLED !== 'true' ||
    !id.success ||
    form.get('confirmed') !== 'yes'
  )
    redirect('/payments?result=invalid');
  let result = 'delete-failed';
  try {
    const response = await client.rpc('overback_delete_unused_payment_destination', {
      p_destination: id.data,
    });
    if (!response.error && ['deleted', 'active', 'referenced', 'missing'].includes(response.data))
      result = 'delete-' + response.data;
  } catch {}
  redirect('/payments?result=' + result);
}

export async function requestTransferCorrection(form: FormData) {
  const client = await authorized(),
    id = idSchema.safeParse(form.get('order_id')),
    note = String(form.get('note') ?? '').trim();
  if (
    process.env.OVERBACK_TRANSFER_CORRECTION_ENABLED !== 'true' ||
    process.env.OVERBACK_RECEIPT_HASH_ENABLED !== 'true' ||
    !id.success ||
    note.length < 3 ||
    note.length > 500 ||
    form.get('confirmed') !== 'yes'
  )
    { returnToOrder(form, 'invalid'); redirect('/payments?tab=review&result=invalid'); }
  let ok = false;
  try {
    const { data, error } = await client.rpc('overback_request_transfer_correction', {
      p_order: id.data,
      p_note: note,
    });
    ok = !error && data === true;
  } catch {}
  returnToOrder(form, ok ? 'saved' : 'failed');
  redirect('/payments?tab=review&order=' + id.data + '&result=' + (ok ? 'saved' : 'failed'));
}
