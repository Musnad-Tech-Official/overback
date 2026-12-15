import {randomBytes} from 'node:crypto';
// Server-only code generation. The database unique constraint is authoritative.
export function generateCouponCode(){return 'OB-'+randomBytes(6).toString('hex').toUpperCase();}
export function campaignDateDefaults(now=Date.now()){
 const local=(ms:number)=>new Date(ms+3*3600000).toISOString().slice(0,16);
 const start=Math.floor(now/60000)*60000;
 return {start:local(start),end:local(start+7*86400000)};
}
export function campaignAmount(kind:string,raw:string){return kind==='free_delivery'?0:/^[0-9]{1,12}$/.test(raw)?Number(raw):NaN;}
