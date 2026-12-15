/** Resolve a real available variant, never fabricate an attribute combination. */
export function resolveVariantOption<T extends {id:string;available:boolean;values:Partial<Record<K,string|null|undefined>>},K extends string>(rows:T[],fields:readonly K[],selected:T|undefined,field:K,value:string):T|undefined{
 const candidates=rows.filter(r=>r.available&&r.values[field]===value);
 return candidates.reduce<T|undefined>((best,row)=>{
  if(!best)return row;
  const score=(r:T)=>fields.reduce((n,k)=>n+Number(k!==field&&!!selected?.values[k]&&r.values[k]===selected.values[k]),0);
  return score(row)>score(best)?row:best;
 },undefined);
}
