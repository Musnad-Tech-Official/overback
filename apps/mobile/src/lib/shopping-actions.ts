import { changeQuantity, MAX_LINES, MAX_QUANTITY, mergeAvailableOrderLines, type CartLine } from './cart';
import type { ShoppingData } from './shopping-reconcile';
type OfferRef = { variant_id: string; in_stock: boolean; max_quantity: number };
export type CartMoveReceipt = { row: CartLine; addedFavorite: boolean; expectedFavorites: string[] };
export function makeActions(
  change: <T>(fn: (data: ShoppingData) => { data: ShoppingData; result: T }) => Promise<T>,
) {
  const update = (fn: (data: ShoppingData) => ShoppingData) =>
    change((data) => ({ data: fn(data), result: undefined }));
  return {
    addQuantity: (id: string, n: number, expected: number) =>
      update((data) => {
        const before = data.cart.find((r) => r.variantId === id)?.quantity ?? 0;
        if (before !== expected) throw Error('cart changed');
        if (
          !Number.isInteger(n) ||
          n < 1 ||
          before + n > MAX_QUANTITY ||
          (!before && data.cart.length >= MAX_LINES)
        )
          throw Error('cart limit');
        return { ...data, cart: changeQuantity(data.cart, id, before + n) };
      }),
    setCheckedQuantity: (id: string, expected: number, n: number, limit: number) =>
      update((data) => {
        const before = data.cart.find((r) => r.variantId === id)?.quantity;
        if (
          before !== expected ||
          !Number.isInteger(n) ||
          n < 1 ||
          n > MAX_QUANTITY ||
          (n > expected && n > limit)
        )
          throw Error('quantity changed or stock limit');
        return { ...data, cart: changeQuantity(data.cart, id, n) };
      }),
    replaceCartOption: (from: CartLine, to: string, limit: number) =>
      update((data) => {
        if (
          !data.cart.some((r) => r.variantId === from.variantId && r.quantity === from.quantity) ||
          to === from.variantId
        )
          throw Error('cart changed');
        const n = (data.cart.find((r) => r.variantId === to)?.quantity ?? 0) + from.quantity;
        if (n > MAX_QUANTITY || n > limit) throw Error('stock limit');
        return { ...data, cart: changeQuantity(changeQuantity(data.cart, from.variantId, 0), to, n) };
      }),
    removeCartLines: (rows: CartLine[]) =>
      update((data) => {
        if (
          rows.some(
            (row) => !data.cart.some((r) => r.variantId === row.variantId && r.quantity === row.quantity),
          )
        )
          throw Error('cart changed');
        return { ...data, cart: data.cart.filter((r) => !rows.some((row) => row.variantId === r.variantId)) };
      }),
    moveCartToFavorite: (row: CartLine) =>
      change((data) => {
        if (!data.cart.some((r) => r.variantId === row.variantId && r.quantity === row.quantity))
          throw Error('cart changed');
        const addedFavorite = !data.favorites.includes(row.variantId);
        if (addedFavorite && data.favorites.length >= 100) throw Error('favorites limit');
        const favorites = addedFavorite ? [row.variantId, ...data.favorites] : data.favorites;
        return {
          data: { ...data, cart: data.cart.filter((r) => r.variantId !== row.variantId), favorites },
          result: { row: { ...row }, addedFavorite, expectedFavorites: [...favorites] },
        };
      }),
    undoCartMove: (receipt: CartMoveReceipt) =>
      update((data) => {
        const { row, addedFavorite, expectedFavorites } = receipt;
        if (
          data.cart.some((r) => r.variantId === row.variantId) ||
          data.cart.length >= MAX_LINES ||
          JSON.stringify(data.favorites) !== JSON.stringify(expectedFavorites)
        )
          throw Error('shopping changed since move');
        return {
          ...data,
          cart: [...data.cart, row],
          favorites: addedFavorite ? data.favorites.filter((id) => id !== row.variantId) : data.favorites,
        };
      }),
    addSavedOptions: (items: { id: string; limit: number }[]) =>
      change((data) => {
        let cart = data.cart,
          added = 0,
          skipped = 0;
        for (const { id, limit } of new Map(items.map((item) => [item.id, item])).values()) {
          const before = cart.find((r) => r.variantId === id)?.quantity ?? 0;
          if (
            !data.favorites.includes(id) ||
            !Number.isFinite(limit) ||
            before + 1 > Math.min(limit, MAX_QUANTITY) ||
            (!before && cart.length >= MAX_LINES)
          ) {
            skipped++;
            continue;
          }
          cart = changeQuantity(cart, id, before + 1);
          added++;
        }
        return { data: { ...data, cart }, result: { added, skipped } };
      }),
    removeFavorites: (ids: string[]) =>
      update((data) => ({ ...data, favorites: data.favorites.filter((id) => !ids.includes(id)) })),
    restoreFavorites: (ids: string[]) =>
      update((data) => {
        const favorites = [...new Set([...ids, ...data.favorites])];
        if (favorites.length > 100) throw Error('favorites limit');
        return { ...data, favorites };
      }),
    restoreMissing: (rows: CartLine[]) =>
      update((data) => {
        const missing = rows.filter((row) => !data.cart.some((r) => r.variantId === row.variantId));
        if (data.cart.length + missing.length > MAX_LINES) throw Error('cart limit');
        return { ...data, cart: [...data.cart, ...missing] };
      }),
    addAvailableOrder: (rows: CartLine[], offers: readonly OfferRef[]) =>
      change((data) => {
        const result = mergeAvailableOrderLines(data.cart, rows, offers);
        return {
          data: { ...data, cart: result.lines },
          result: { added: result.added, skipped: result.skipped },
        };
      }),
    toggleFavorite: (id: string) =>
      update((data) => {
        const exists = data.favorites.includes(id);
        if (!exists && data.favorites.length >= 100) throw Error('favorites limit');
        return {
          ...data,
          favorites: exists ? data.favorites.filter((v) => v !== id) : [id, ...data.favorites],
        };
      }),
    // One CAS write for all purchased rows. A concurrently changed quantity is
    // retained; successful order creation is never retried because cleanup failed.
    removePurchased: (rows: readonly { variant_id: string; quantity: number }[]) =>
      update((data) => ({
        ...data,
        cart: data.cart.filter(
          (row) => !rows.some((r) => r.variant_id === row.variantId && r.quantity === row.quantity),
        ),
      })),
  };
}
