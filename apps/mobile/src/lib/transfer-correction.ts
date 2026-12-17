import { isOrderReceiptPath } from '@overback/validation';

export type Correction = {
  note: string;
  due_at: string;
  old_path: string;
  latest_path: string | null;
  completed: boolean;
  remaining: number;
};

export function correctedPath(order: string, previous: string, value: unknown): value is string {
  return (
    isOrderReceiptPath(order, previous) &&
    isOrderReceiptPath(order, value) &&
    value !== order + '/receipt' &&
    value !== previous &&
    (previous === order + '/receipt' || Number(value.slice(-1)) > Number(previous.slice(-1)))
  );
}

export function parseCorrection(order: string, value: unknown): Correction | null {
  if (value === null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) throw Error('invalid correction');
  const row = value as Correction;
  if (
    typeof row.note !== 'string' ||
    row.note.trim().length < 3 ||
    row.note.length > 500 ||
    typeof row.due_at !== 'string' ||
    !Number.isFinite(Date.parse(row.due_at)) ||
    !isOrderReceiptPath(order, row.old_path) ||
    (row.latest_path !== null &&
      row.latest_path !== row.old_path &&
      !correctedPath(order, row.old_path, row.latest_path)) ||
    typeof row.completed !== 'boolean' ||
    (row.completed && !correctedPath(order, row.old_path, row.latest_path)) ||
    !Number.isInteger(row.remaining) ||
    row.remaining < 0 ||
    row.remaining > 3
  )
    throw Error('invalid correction');
  return row;
}
