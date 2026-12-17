'use server';
import { redirect } from 'next/navigation';
import { serverAuth, hasAuthConfig } from '../../lib/server-auth';
import { resolveStaffAccess } from '../../lib/staff-access';
import { idSchema, returnPolicyInputSchema } from '@overback/validation';
import { parseReturnQuantities as quantities } from '../../lib/return-quantities';
import {
  requestCustomerReturn,
  changeCustomerReturn,
  saveReturnPolicy,
  requestPartialReturn,
  inspectPartialReturn,
  loadPartialReturnDetails,
  linkExchange,
} from '@overback/api';
import { summarizeInspection } from '../../lib/partial-inspection';
import { returnFailure } from '../../lib/return-feedback';
async function authorized() {
  if (!hasAuthConfig() || process.env.OVERBACK_RETURNS_ENABLED !== 'true') redirect('/');
  const client = await serverAuth(),
    access = await resolveStaffAccess(client);
  if (access.kind !== 'allowed') redirect('/');
  return { client, role: access.role };
}
const finish = (result: string, order?: string, mode?: 'partial') =>
  redirect(
    '/returns?result=' +
      result +
      (result !== 'saved' && order && idSchema.safeParse(order).success
        ? '&new=1&order=' + order + (mode ? '&mode=' + mode : '')
        : ''),
  );
export async function requestReturn(form: FormData) {
  const { client, role } = await authorized();
  if (!['owner', 'admin', 'sales'].includes(role)) redirect('/');
  let result = 'failed';
  try {
    if (form.get('confirmed') === 'yes') {
      await requestCustomerReturn(
        client,
        idSchema.parse(form.get('id')),
        idSchema.parse(form.get('order')),
        String(form.get('note') ?? ''),
      );
      result = 'saved';
    }
  } catch (e) {
    result = returnFailure(e);
  }
  finish(result, String(form.get('order') ?? ''));
}
function finishReview(form: FormData, result: string) {
  const raw = String(form.get('page') ?? '0');
  const page = /^\d{1,5}$/.test(raw) ? Math.min(10000, Number(raw)) : 0;
  const focus = idSchema.safeParse(form.get('id')).data;
  redirect('/returns?page=' + page + (result === 'saved' && focus ? '&focus=' + focus : '&result=' + result));
}
export async function reviewReturn(form: FormData) {
  const { client, role } = await authorized();
  const action = String(form.get('action'));
  const allowed = ['approve', 'reject'].includes(action)
    ? ['owner', 'admin', 'sales']
    : ['restock', 'discard'].includes(action)
      ? ['owner', 'admin', 'inventory']
      : action === 'refund'
        ? ['owner', 'admin', 'accountant']
        : [];
  if (!allowed.includes(role)) redirect('/');
  let result = 'failed';
  try {
    if (form.get('confirmed') === 'yes') {
      const state = await changeCustomerReturn(
        client,
        idSchema.parse(form.get('id')),
        action as 'approve' | 'reject' | 'restock' | 'discard' | 'refund',
        String(form.get('note') ?? ''),
        String(form.get('account') ?? ''),
        String(form.get('reference') ?? ''),
      );
      if (
        state ===
        (action === 'approve'
          ? 'approved'
          : action === 'reject'
            ? 'rejected'
            : action === 'refund'
              ? 'refunded'
              : 'received')
      )
        result = 'saved';
    }
  } catch (e) {
    result = returnFailure(e);
  }
  finishReview(form, result);
}
export async function updateReturnPolicy(form: FormData) {
  const { client, role } = await authorized();
  if (!['owner', 'admin'].includes(role)) redirect('/');
  const parsed = returnPolicyInputSchema.safeParse({
    kind: form.get('kind'),
    target: form.get('target'),
    allowed: form.get('allowed') === 'true',
    days: form.get('allowed') === 'true' ? Number(form.get('days')) : 0,
    refund_delivery: form.get('allowed') === 'true' && form.get('delivery') === 'yes',
  });
  let result = 'failed';
  try {
    if (form.get('confirmed') === 'yes' && parsed.success) {
      const v = parsed.data;
      if (process.env.OVERBACK_WORKSPACE_CONTRACTS_ENABLED === 'true') {
        const expected = String(form.get('expected') ?? '');
        if (expected && !Number.isFinite(Date.parse(expected))) throw Error('invalid revision');
        const r = await client.rpc('overback_save_return_policy_guarded', {
          p_kind: v.kind,
          p_target: v.target,
          p_allowed: v.allowed,
          p_days: v.days,
          p_delivery: v.refund_delivery,
          p_expected: expected || null,
        });
        if (r.error) throw r.error;
        idSchema.parse(r.data);
      } else await saveReturnPolicy(client, v);
      result = 'saved';
    }
  } catch (e) {
    result =
      e && typeof e === 'object' && 'code' in e && e.code === '40001' ? 'policy-stale' : returnFailure(e);
  }
  redirect('/returns?view=policy&result=' + result);
}
export async function deleteReturnPolicy(form: FormData) {
  const { client, role } = await authorized();
  if (!['owner', 'admin'].includes(role) || process.env.OVERBACK_WORKSPACE_CONTRACTS_ENABLED !== 'true')
    redirect('/');
  const id = idSchema.safeParse(form.get('id')),
    expected = String(form.get('expected') ?? '');
  let result = 'failed';
  if (id.success && Number.isFinite(Date.parse(expected)) && form.get('confirmed') === 'yes')
    try {
      const r = await client.rpc('overback_delete_return_policy', { p_id: id.data, p_expected: expected });
      if (!r.error && r.data === 'deleted') result = 'saved';
      else if (r.error?.code === '40001') result = 'policy-stale';
    } catch {}
  redirect('/returns?view=policy&result=' + result);
}

export async function requestPartial(form: FormData) {
  const { client, role } = await authorized();
  if (process.env.OVERBACK_PARTIAL_RETURNS_ENABLED !== 'true' || !['owner', 'admin', 'sales'].includes(role))
    redirect('/');
  let result = 'failed';
  try {
    if (form.get('confirmed') === 'yes') {
      await requestPartialReturn(
        client,
        idSchema.parse(form.get('id')),
        idSchema.parse(form.get('order')),
        String(form.get('note') ?? ''),
        quantities(form, 'variant:', 'variant_id'),
      );
      result = 'saved';
    }
  } catch (e) {
    result = returnFailure(e);
  }
  finish(result, String(form.get('order') ?? ''), 'partial');
}
export async function inspectPartial(form: FormData) {
  const { client, role } = await authorized();
  if (
    process.env.OVERBACK_PARTIAL_RETURNS_ENABLED !== 'true' ||
    !['owner', 'admin', 'inventory'].includes(role)
  )
    redirect('/');
  let result = 'check-input';
  try {
    const id = idSchema.parse(form.get('id')),
      note = String(form.get('note') ?? '').trim();
    if (form.get('confirmed') === 'yes' && note.length >= 3 && note.length <= 500) {
      const [detail] = await loadPartialReturnDetails(client, [id]);
      const values = Object.fromEntries(
        Array.from(form)
          .filter(([k]) => k.startsWith('lot:'))
          .map(([k, v]) => [k.slice(4), String(v)]),
      );
      if (!detail || !summarizeInspection(detail, values).valid) result = 'quantity-conflict';
      else {
        await inspectPartialReturn(client, id, note, quantities(form, 'lot:', 'lot_id'));
        result = 'saved';
      }
    }
  } catch (e) {
    result = returnFailure(e);
  }
  finishReview(form, result);
}

export async function completeExchange(form: FormData) {
  const { client, role } = await authorized();
  if (process.env.OVERBACK_EXCHANGES_ENABLED !== 'true' || !['owner', 'admin', 'sales'].includes(role))
    redirect('/');
  let result = 'failed';
  try {
    if (form.get('confirmed') === 'yes') {
      await linkExchange(
        client,
        idSchema.parse(form.get('return')),
        idSchema.parse(String(form.get('replacement') ?? '').trim()),
      );
      result = 'saved';
    }
  } catch (e) {
    result = returnFailure(e);
  }
  redirect('/returns?view=exchange&result=' + result);
}
