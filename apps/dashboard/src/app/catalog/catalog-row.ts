import type { Section } from '../../lib/catalog-admin';

export type Row = Record<string, unknown>;
export const rowText = (r: Row | undefined, key: string) => String(r?.[key] ?? '');
export const optionText = (r: Row) => rowText(r, 'name_ar') + (r.sku ? ' · ' + rowText(r, 'sku') : '');
export const productName = (r: Row | undefined) => {
  const product = r?.catalog_products,
    one = Array.isArray(product) ? product[0] : product;
  return isRecord(one) ? rowText(one, 'name_ar') : '';
};
export const isRecord = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);
export const records = (value: unknown): Row[] => (Array.isArray(value) ? value.filter(isRecord) : []);
export const rowKey = (row: Row, section: Section) =>
  section === 'currencies'
    ? rowText(row, 'code')
    : section === 'rates'
      ? rowText(row, 'region_id') + ':' + rowText(row, 'currency_code')
      : section === 'prices'
        ? rowText(row, 'variant_id') + ':' + rowText(row, 'region_id')
        : rowText(row, 'id');
export const rowLabel = (row: Row, section: Section, regions: Row[], variants: Row[]) => {
  if (section === 'rates')
    return (
      (regions.find((r) => r.id === row.region_id)?.name_ar ?? '—') + ' / ' + rowText(row, 'currency_code')
    );
  if (section === 'prices') {
    const variant = variants.find((r) => r.id === row.variant_id);
    return [
      productName(variant),
      rowText(variant, 'name_ar') || '—',
      rowText(
        regions.find((r) => r.id === row.region_id),
        'name_ar',
      ) || '—',
    ]
      .filter(Boolean)
      .join(' / ');
  }
  return rowText(row, 'name_ar');
};

// Keep display order and regional price rows intact. A missing option still has a group.
export function groupVariantPrices(prices: Row[], variants: Row[]) {
  const byId = new Map(variants.map((variant) => [rowText(variant, 'id'), variant]));
  const groups = new Map<string, Row[]>();
  for (const price of prices) {
    const id = rowText(price, 'variant_id');
    const group = groups.get(id);
    if (group) group.push(price);
    else groups.set(id, [price]);
  }
  return Array.from(groups, ([id, group]) => ({ id, variant: byId.get(id), group }));
}

// A summary is aggregated across variants. It can identify blockers but cannot
// establish that a specific variant is purchasable in the customer's region.
export function catalogBlocker(summary: Row | undefined) {
  if (!summary) return null;
  if (summary.option_count === 0) return 'أضف خيار بيع';
  const noPrice = summary.price_min === null;
  const noStock = summary.available === '0';
  if (noPrice && noStock) return 'أضف سعرًا وراجع المخزون';
  if (noPrice) return 'أضف سعر بيع';
  if (noStock) return 'راجع توفر المخزون';
  return null;
}
