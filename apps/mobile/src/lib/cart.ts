import type {Offer} from './catalog';
import type {CartLine} from '@overback/types';
export type {CartLine} from '@overback/types';
import {idSchema,cartLineSchema} from '@overback/validation';
export const MAX_LINES=30,MAX_QUANTITY=99;
const validId=(id:unknown):id is string=>idSchema.safeParse(id).success;
export function cleanCart(value:unknown):CartLine[]{
 if(!Array.isArray(value))return [];
 const result:CartLine[]=[];
 for(const row of value){const parsed=cartLineSchema.safeParse(row);if(!parsed.success||result.some(r=>r.variantId===parsed.data.variantId))continue;result.push(parsed.data);if(result.length===MAX_LINES)break;}
 return result;
}
export function changeQuantity(lines:CartLine[],id:string,quantity:number):CartLine[]{
 if(!validId(id)||!Number.isInteger(quantity)||quantity<0||quantity>MAX_QUANTITY)return lines;
 if(quantity===0)return lines.filter(l=>l.variantId!==id);
 if(lines.some(l=>l.variantId===id))return lines.map(l=>l.variantId===id?{variantId:id,quantity}:l);
 return lines.length<MAX_LINES?[...lines,{variantId:id,quantity}]:lines;
}
// Exact integer arithmetic, including amounts above JS safe integer range.
function cents(s:string):bigint|null{
 if(!/^\d{1,24}(\.\d{1,2})?$/.test(s))return null;
 const [whole,decimal='']=s.split('.');return BigInt(whole!)*100n+BigInt(decimal.padEnd(2,'0'));
}
export function cartTotals(lines:CartLine[],offers:Offer[],currency:'YER'|'SAR'|'USD'){
 let base=0n,display=0n;
 const rows=lines.map(line=>{const offer=offers.find(o=>o.variant_id===line.variantId&&o.currency_code===currency);
 if(!offer||offer.in_stock!==true)return {line,offer,subtotal:null};
 const b=cents(offer.price_yer),d=cents(offer.display_price);
 if(b===null||d===null||b<=0n||d<=0n||b%100n!==0n||(currency==='YER'&&d%100n!==0n))return {line,offer,subtotal:null};
 const q=BigInt(line.quantity);base+=b*q;display+=d*q;
 return {line,offer,subtotal:formatCents(d*q,currency==='YER')};
 });
 return {rows,complete:lines.length>0&&rows.every(r=>r.subtotal!==null),baseYER:formatCents(base,true),display:formatCents(display,currency==='YER')};
}
function formatCents(v:bigint,whole:boolean){return whole?(v/100n).toString():(v/100n).toString()+'.'+(v%100n).toString().padStart(2,'0');}

/** Reorder is cart preparation, not a stock reservation or purchase. Preserve existing quantities and skip lines that would exceed limits. */
export function mergeAvailableOrderLines(existing:CartLine[],requested:CartLine[],offers:readonly (Pick<Offer,'variant_id'|'in_stock'>&{max_quantity:number})[]){
 let lines=cleanCart(existing),added=0,skipped=0;
 for(const row of cleanCart(requested)){
  const before=lines.find(l=>l.variantId===row.variantId)?.quantity??0;
  const offer=offers.find(o=>o.variant_id===row.variantId);
  if(!offer?.in_stock||!Number.isInteger(offer.max_quantity)||before+row.quantity>Math.min(MAX_QUANTITY,offer.max_quantity)||(!before&&lines.length>=MAX_LINES)){skipped++;continue;}
  lines=changeQuantity(lines,row.variantId,before+row.quantity);added++;
 }
 return {lines,added,skipped};
}
