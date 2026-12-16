// Aggregate only the same validated order cohort. Never mix currencies or label gross values as receipts/profit.
import type {loadOrderOperationsReport} from '@overback/api';
type Row=Awaited<ReturnType<typeof loadOrderOperationsReport>>['rows'][number];
const currencies=['YER','SAR','USD'] as const;
export function orderAmountCents(value:string){if(!/^\d+(?:\.\d{1,2})?$/.test(value))throw Error('invalid gross amount');const [whole,fraction='']=value.split('.');return BigInt(whole!)*BigInt(100)+BigInt(fraction.padEnd(2,'0'));}
function display(value:bigint){return (value/BigInt(100)).toString()+'.'+(value%BigInt(100)).toString().padStart(2,'0');}
export function summarizeOrderOperations(rows:readonly Row[]){
 const seen=new Set<string>();
 for(const r of rows){const key=[r.currency_code,r.status,r.payment_method].join(':');if(seen.has(key))throw Error('duplicate report group');seen.add(key);if(!/^\d+$/.test(r.order_count))throw Error('invalid count');}
 return currencies.flatMap(currency=>{
  const group=rows.filter(r=>r.currency_code===currency);if(!group.length)return [];
  const total=group.reduce((n,r)=>n+BigInt(r.order_count),BigInt(0)),delivered=group.filter(r=>r.status==='delivered'),cancelled=group.filter(r=>r.status==='cancelled'),cod=group.filter(r=>r.payment_method==='cash_on_delivery'),transfer=group.filter(r=>r.payment_method==='manual_transfer');
  const count=(x:Row[])=>x.reduce((n,r)=>n+BigInt(r.order_count),BigInt(0)),gross=(x:Row[])=>display(x.reduce((n,r)=>n+orderAmountCents(r.gross_order_value),BigInt(0)));
  return [{currency,total:total.toString(),delivered:count(delivered).toString(),cancelled:count(cancelled).toString(),other:(total-count(delivered)-count(cancelled)).toString(),cod:count(cod).toString(),transfer:count(transfer).toString(),gross:gross(group),deliveredGross:gross(delivered),cancelledGross:gross(cancelled)}];
 });
}
