export type DraftKind='percentage'|'fixed_yer'|'free_delivery';
const integer=(s:string)=>/^[0-9]{1,12}$/.test(s)?BigInt(s):null;
export function simulateDraft(kind:DraftKind,amount:string,minimum:string,products:string,delivery:string){
 const a=integer(amount),m=integer(minimum),p=integer(products),d=integer(delivery);
 if(a===null||m===null||p===null||d===null)return null;
 if(kind==='percentage'&&(a<BigInt(1)||a>BigInt(100))||kind==='fixed_yer'&&a<BigInt(1)||kind==='free_delivery'&&a!==BigInt(0))return null;
 const eligible=p>=m;
 const discount=!eligible?BigInt(0):kind==='percentage'?p*a/BigInt(100):kind==='fixed_yer'?(a<p?a:p):d;
 return {eligible,discount:discount.toString(),total:(p+d-discount).toString()};
}

export const campaignTimingLabels={scheduled:'لم تبدأ بعد',current:'ضمن فترة الحملة',expired:'انتهت الفترة',invalid:'فترة غير صالحة'} as const;
export function campaignTiming(start:unknown,end:unknown,now=Date.now()):keyof typeof campaignTimingLabels{
 if(typeof start!=='string'||typeof end!=='string')return 'invalid';
 const a=Date.parse(start),b=Date.parse(end);
 if(!Number.isFinite(a)||!Number.isFinite(b)||!Number.isFinite(now)||a>=b)return 'invalid';
 return now<a?'scheduled':now>=b?'expired':'current';
}
export function campaignTimingFilter(raw:unknown){return raw==='scheduled'||raw==='current'||raw==='expired'?raw:'';}
