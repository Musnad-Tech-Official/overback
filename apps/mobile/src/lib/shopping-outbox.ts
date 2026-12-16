import { shoppingOutboxSchema, idSchema } from '@overback/validation';
import { sessionStorage } from './session-storage';
export type ShoppingOutbox = ReturnType<typeof shoppingOutboxSchema.parse>;
export const shoppingOutboxKey = (id: string) =>
  'overback.shopping.pending.v1.' + idSchema.parse(id).toLowerCase();
export async function readShoppingOutbox(userId: string): Promise<ShoppingOutbox | null> {
  const raw = await sessionStorage.getItem(shoppingOutboxKey(userId));
  if (raw === null) return null;
  const p = shoppingOutboxSchema.parse(JSON.parse(raw));
  if (p.userId !== userId.toLowerCase()) throw Error('outbox owner mismatch');
  return p;
}
export async function persistShoppingOutbox(userId: string, pending: ShoppingOutbox, replacing?: string) {
  const p = shoppingOutboxSchema.parse(pending);
  if (p.userId !== userId.toLowerCase()) throw Error('outbox owner mismatch');
  const current = await readShoppingOutbox(userId);
  if (replacing !== undefined) {
    if (current?.write.operation !== replacing || replacing === p.write.operation)
      throw Error('pending shopping operation changed');
  } else if (current) throw Error('pending shopping operation exists');
  // Replace in one storage write. Never delete the previous operation first.
  await sessionStorage.setItem(shoppingOutboxKey(userId), JSON.stringify(p));
}
export async function clearShoppingOutbox(userId: string, operation: string) {
  const p = await readShoppingOutbox(userId);
  if (p && p.write.operation === operation) await sessionStorage.removeItem(shoppingOutboxKey(userId));
}

// Serialize account outbox writes across browser tabs when Web Locks is supported.
export async function withShoppingWriteLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks?.request)
    return navigator.locks.request(shoppingOutboxKey(userId), { mode: 'exclusive' }, fn);
  return fn();
}
