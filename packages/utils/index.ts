export const currencyLabels={YER:'ر.ي',SAR:'ر.س',USD:'دولار'} as const;
export function formatCatalogPrice(amount:string,currency:keyof typeof currencyLabels){
 if(!/^\d+(\.\d{1,2})?$/.test(amount))return '—';
 const [whole,decimal]=amount.split('.');
 return whole!.replace(/\B(?=(\d{3})+(?!\d))/g,',')+(decimal?'.'+decimal:'')+' '+currencyLabels[currency];
}
export function parseMinorUnits(amount:string,scale=2):bigint|null{
 const m=/^(-?)(\d+)(?:\.(\d+))?$/.exec(amount.trim());
 if(!m)return null;
 const neg=m[1]==='-',whole=m[2]!,frac=(m[3]??'').slice(0,scale).padEnd(scale,'0');
 const value=BigInt(whole)*BigInt(10**scale)+BigInt(frac);
 return neg?-value:value;
}
export function compareDecimalAmounts(a:string,b:string):number{
 const x=parseMinorUnits(a,6),y=parseMinorUnits(b,6);
 if(x===null||y===null)return 0;
 return x<y?-1:x>y?1:0;
}
export function discountPercent(previous:string,current:string):number{
 const prev=parseMinorUnits(previous,6),curr=parseMinorUnits(current,6);
 if(prev===null||curr===null||prev<=BigInt(0)||curr>=prev)return 0;
 return Number(((prev-curr)*BigInt(100))/prev);
}
export function normalizeCatalogSearch(value:string){return value.trim().slice(0,100).replace(/[%_*\\]/g,' ').replace(/\s+/g,' ').trim();}
