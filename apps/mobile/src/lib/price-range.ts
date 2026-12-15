export function normalizePriceInput(value:string){
 return value.trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)%16)).replace(/٫/g,'.');
}
export type PriceThumb='min'|'max';
export const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
export function rangeValues(min:string,max:string,lower:number,upper:number){
 const parse=(v:string,fallback:number)=>v.trim()&&Number.isFinite(Number(v))?clamp(Number(v),lower,upper):fallback;
 const a=parse(min,lower),b=parse(max,upper);
 return {min:Math.min(a,b),max:Math.max(a,b)};
}
export function priceAtRatio(ratio:number,lower:number,upper:number,decimals:0|2){
 const scale=10**decimals,step=Math.max(1,Math.round((upper-lower)*scale/100));
 const start=Math.round(lower*scale),end=Math.round(upper*scale);
 const t=clamp(ratio,0,1);
 if(t===0)return start/scale;if(t===1)return end/scale;
 return clamp(start+Math.round((end-start)*t/step)*step,start,end)/scale;
}
export function nearestThumb(value:number,min:number,max:number,last:PriceThumb='min'):PriceThumb{
 if(min===max&&value!==min)return value<min?'min':'max';
 const a=Math.abs(value-min),b=Math.abs(value-max);
 return a===b?last:a<b?'min':'max';
}
export function constrainedPrice(thumb:PriceThumb,value:number,min:number,max:number,lower:number,upper:number){
 return thumb==='min'?clamp(value,lower,max):clamp(value,min,upper);
}
