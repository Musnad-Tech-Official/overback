import type { loadPartialReturnDetails } from '@overback/api';

export type ReturnDetail = Awaited<ReturnType<typeof loadPartialReturnDetails>>[number];
export type LotInput = Readonly<Record<string, string>>;

// The per-lot ceiling in the RPC does not replace the per-variant ceiling.
export function summarizeInspection(detail: ReturnDetail, input: LotInput) {
  const variants = new Set(detail.lines.map((item) => item.variant_id));
  const ids = new Set(detail.lots.map((item) => item.lot_id));
  const complete =
    detail.lines.length > 0 &&
    variants.size === detail.lines.length &&
    ids.size === detail.lots.length &&
    detail.lots.every((lot) => variants.has(lot.variant_id)) &&
    Object.keys(input).every((id) => ids.has(id));
  const rows = detail.lines.map((item) => {
    const lots = detail.lots.filter((lot) => lot.variant_id === item.variant_id);
    let restock = 0;
    let valid = lots.length > 0;
    for (const lot of lots) {
      const raw = input[lot.lot_id];
      if (raw === undefined || !/^\d{1,2}$/.test(raw) || Number(raw) > (lot.expired ? 0 : lot.quantity)) {
        valid = false;
        continue;
      }
      restock += Number(raw);
    }
    const excess = restock > item.quantity;
    return { item, lots, restock, excess, valid: valid && !excess };
  });
  const valid = complete && rows.every((row) => row.valid);
  const restock = rows.reduce((n, row) => n + row.restock, 0);
  const total = rows.reduce((n, row) => n + row.item.quantity, 0);
  return { rows, valid, total, restock, discard: valid ? total - restock : null };
}
