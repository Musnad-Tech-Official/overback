// Aggregate only the same validated order cohort. Never mix currencies or label gross values as receipts/profit.
import type {orderOperationsReportSchema} from '@overback/validation';
import type {z} from 'zod';
type Row=z.infer<typeof orderOperationsReportSchema>['rows'][number];
const currencies=['YER','SAR','USD'] as const;
function cents(value:string){if(!/^\d+(?:\.\d{1,2})?$/.test(value))throw Error('invalid gross amount');const [whole,fraction='']=value.split('.');return BigInt(whole!)*100n+BigInt(fraction.padEnd(2,'0'));}
function display(value:bigint){return (value/100n).toString()+'.'+(value%100n).toString().padStart(2,'0');}
export function summarizeOrderOperations(rows:readonly Row[]){
 const seen=new Set<string>();
 for(const r of rows){const key=[r.currency_code,r.status,r.payment_method].join(':');if(seen.has(key))throw Error('duplicate report group');seen.add(key);if(!/^\d+$/.test(r.order_count))throw Error('invalid count');}
 return currencies.flatMap(currency=>{
  const group=rows.filter(r=>r.currency_code===currency);if(!group.length)return [];
  const total=group.reduce((n,r)=>n+BigInt(r.order_count),0n),delivered=group.filter(r=>r.status==='delivered'),cancelled=group.filter(r=>r.status==='cancelled'),cod=group.filter(r=>r.payment_method==='cash_on_delivery'),transfer=group.filter(r=>r.payment_method==='manual_transfer');
  const count=(x:Row[])=>x.reduce((n,r)=>n+BigInt(r.order_count),0n),gross=(x:Row[])=>display(x.reduce((n,r)=>n+cents(r.gross_order_value),0n));
  return [{currency,total:total.toString(),delivered:count(delivered).toString(),cancelled:count(cancelled).toString(),other:(total-count(delivered)-count(cancelled)).toString(),cod:count(cod).toString(),transfer:count(transfer).toString(),gross:gross(group),deliveredGross:gross(delivered),cancelledGross:gross(cancelled)}];
 });
}
