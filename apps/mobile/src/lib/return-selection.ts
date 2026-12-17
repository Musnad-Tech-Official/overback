import { ledgerMicros, ledgerDecimalString } from '@overback/validation';
import type { loadMyPartialOptions } from '@overback/api';

export function returnSelection(
  options: Awaited<ReturnType<typeof loadMyPartialOptions>>,
  counts: Record<string, number>,
  limit: string,
) {
  let amount = 0n;
  const lines: { variant_id: string; quantity: number }[] = [];
  for (const line of options) {
    const quantity = counts[line.variant_id] ?? 0;
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > line.quantity) return null;
    if (quantity === 0) continue;
    lines.push({ variant_id: line.variant_id, quantity });
    amount += ledgerMicros(line.unit_display) * BigInt(quantity);
  }
  // Never drop a selection silently if the set of eligible products changed.
  if (Object.entries(counts).some(([id, n]) => n !== 0 && !lines.some((line) => line.variant_id === id)))
    return null;
  return { lines, amount: ledgerDecimalString(amount), valid: amount > 0n && amount < ledgerMicros(limit) };
}
