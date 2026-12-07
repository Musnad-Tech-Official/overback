export type DraftKind='percentage'|'fixed_yer'|'free_delivery';
const integer=(s:string)=>/^[0-9]{1,12}$/.test(s)?BigInt(s):null;
export function simulateDraft(kind:DraftKind,amount:string,minimum:string,products:string,delivery:string){
 const a=integer(amount),m=integer(minimum),p=integer(products),d=integer(delivery);
 if(a===null||m===null||p===null||d===null)return null;
 if(kind==='percentage'&&(a<1n||a>100n)||kind==='fixed_yer'&&a<1n||kind==='free_delivery'&&a!==0n)return null;
 const eligible=p>=m;
 const discount=!eligible?0n:kind==='percentage'?p*a/100n:kind==='fixed_yer'?(a<p?a:p):d;
 return {eligible,discount:discount.toString(),total:(p+d-discount).toString()};
}
