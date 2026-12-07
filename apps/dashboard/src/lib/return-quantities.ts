import {idSchema} from '@overback/validation';

type QuantityKey = 'variant_id' | 'lot_id';
export function parseReturnQuantities<K extends QuantityKey>(form: FormData, prefix: string, key: K) {
  const rows: (Record<K,string> & {quantity:number})[] = [];
  const seen = new Set<string>();
  for (const [name, value] of form.entries()) {
    if (!name.startsWith(prefix)) continue;
    if (typeof value !== 'string' || !/^[0-9]{1,2}$/.test(value)) throw Error('invalid quantity');
    const id = idSchema.parse(name.slice(prefix.length));
    const normalized = id.toLowerCase();
    if (seen.has(normalized)) throw Error('duplicate quantity');
    seen.add(normalized);
    const quantity = Number(value);
    if (quantity > 0) rows.push({[key]:id,quantity} as Record<K,string> & {quantity:number});
  }
  return rows;
}
