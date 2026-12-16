import type { ShoppingOutbox } from './shopping-outbox';
import type { shoppingStateSchema } from '@overback/validation';
export type ShoppingState = ReturnType<typeof shoppingStateSchema.parse>;
export type ShoppingData = Pick<ShoppingState, 'cart' | 'favorites'>;
// Migration of guest state is an idempotent union (max quantity, not addition).
// Preserve account rows first; return overflow explicitly rather than silently discard.
export function mergeGuestShopping(account: ShoppingData, guest: ShoppingData) {
  const cart = account.cart.map((r) => ({ ...r })),
    favorites = [...account.favorites],
    remaining: ShoppingData = { cart: [], favorites: [] };
  for (const row of guest.cart) {
    const index = cart.findIndex((r) => r.variantId === row.variantId);
    if (index >= 0) {
      cart[index] = { ...cart[index]!, quantity: Math.max(cart[index]!.quantity, row.quantity) };
    } else if (cart.length < 30) cart.push({ ...row });
    else remaining.cart.push({ ...row });
  }
  for (const id of guest.favorites) {
    if (favorites.includes(id)) continue;
    if (favorites.length < 100) favorites.push(id);
    else remaining.favorites.push(id);
  }
  return { data: { cart, favorites }, remaining };
}
// Three-way rebase preserves remote changes to untouched variants. Conflicting
// changes to the same cart row require a user decision, never a silent overwrite.
export function rebaseShopping(base: ShoppingData, local: ShoppingData, remote: ShoppingData) {
  const ids = [...new Set([...base.cart, ...local.cart, ...remote.cart].map((r) => r.variantId))];
  const qty = (state: ShoppingData, id: string) => state.cart.find((r) => r.variantId === id)?.quantity ?? 0;
  const conflicts: string[] = [],
    cart: ShoppingData['cart'] = [];
  for (const id of ids) {
    const b = qty(base, id),
      l = qty(local, id),
      r = qty(remote, id);
    if (l !== b && r !== b && l !== r) conflicts.push(id);
    const n = l === b ? r : r === b || l === r ? l : r;
    if (n) cart.push({ variantId: id, quantity: n });
  }
  const favIds = [...new Set([...remote.favorites, ...local.favorites, ...base.favorites])];
  const favorites = favIds.filter((id) => {
    const b = base.favorites.includes(id),
      l = local.favorites.includes(id),
      r = remote.favorites.includes(id);
    return l === b ? r : l;
  });
  return { data: { cart, favorites }, conflicts, overflow: cart.length > 30 || favorites.length > 100 };
}

// Offer a new operation only for an explicitly reviewed, non-overlapping change.
// Guest imports keep their snapshot and overflow together; the customer may
// restart the import after accepting the current account state.
export function shoppingConflict(pending: ShoppingOutbox | null, remote?: ShoppingState) {
  if (
    !pending ||
    !remote ||
    remote.revision === pending.base.revision ||
    remote.revision === pending.write.operation
  )
    return null;
  if (pending.guestImport) return { kind: 'guest' } as const;
  const { data, conflicts, overflow } = rebaseShopping(pending.base, pending.write, remote);
  if (conflicts.length) return { kind: 'quantity' } as const;
  if (overflow) return { kind: 'capacity' } as const;
  return { kind: 'merge', data } as const;
}

export function prepareShoppingMerge(
  reviewed: ShoppingOutbox,
  stored: ShoppingOutbox | null,
  reviewedState: ShoppingState,
  current: ShoppingState,
  operation: string,
): ShoppingOutbox {
  if (
    !stored ||
    stored.userId !== reviewed.userId ||
    stored.write.operation !== reviewed.write.operation ||
    stored.base.revision !== reviewed.base.revision ||
    current.revision !== reviewedState.revision ||
    operation === stored.write.operation ||
    operation === current.revision
  )
    throw Error('shopping review changed');
  const decision = shoppingConflict(stored, current);
  if (decision?.kind !== 'merge') throw Error('shopping changes require review');
  return {
    userId: stored.userId,
    base: current,
    write: { operation, expected: current.revision, ...decision.data },
  };
}
