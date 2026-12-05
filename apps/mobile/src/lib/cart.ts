import type {Offer} from './catalog';
export type CartLine={variantId:string;quantity:number};
export const MAX_LINES=30,MAX_QUANTITY=99;
const validId=(id:unknown):id is string=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);
export function cleanCart(value:unknown):CartLine[]{
 if(!Array.isArray(value))return [];
 const result:CartLine[]=[];
 for(const row of value){if(!row||!validId(row.variantId)||!Number.isInteger(row.quantity)||row.quantity<1||row.quantity>MAX_QUANTITY||result.some(r=>r.variantId===row.variantId))continue;result.push({variantId:row.variantId,quantity:row.quantity});if(result.length===MAX_LINES)break;}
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
