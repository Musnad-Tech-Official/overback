export const currencyLabels={YER:'ر.ي',SAR:'ر.س',USD:'دولار'} as const;
export function formatCatalogPrice(amount:string,currency:keyof typeof currencyLabels){
 if(!/^\d+(\.\d{1,2})?$/.test(amount))return '—';
 const [whole,decimal]=amount.split('.');
 return whole!.replace(/\B(?=(\d{3})+(?!\d))/g,',')+(decimal?'.'+decimal:'')+' '+currencyLabels[currency];
}
export function normalizeCatalogSearch(value:string){return value.trim().slice(0,100).replace(/[%_*\\]/g,' ').replace(/\s+/g,' ').trim();}
