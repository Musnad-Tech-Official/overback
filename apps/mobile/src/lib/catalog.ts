import type {Currency} from '../state/catalog-state';
export type Category={id:string;name_ar:string;sort_order:number};
export type Region={id:string;name_ar:string};
export type CurrencyOption={code:Currency;name_ar:string};
export type Offer={variant_id:string;product_id:string;category_id:string;category_name:string;product_name:string;variant_name:string;description:string;image_url:string|null;region_id:string;currency_code:Currency;price_yer:string;display_price:string;rate_id:string|null;in_stock:boolean};
export const currencyLabels:Record<Currency,string>={YER:'ر.ي',SAR:'ر.س',USD:'دولار'};
/** Postgres returns decimal text. Group digits without floating-point arithmetic. */
export function formatCatalogPrice(amount:string,currency:Currency){
 if(!/^\d+(\.\d{1,2})?$/.test(amount))return '—';
 const [whole,decimal]=amount.split('.');
 const value=whole!.replace(/\B(?=(\d{3})+(?!\d))/g,',')+(decimal?'.'+decimal:'');
 return value+' '+currencyLabels[currency];
}
export function normalizeCatalogSearch(value:string){return value.trim().slice(0,100).replace(/[%_*\\]/g,' ').replace(/\s+/g,' ').trim();}
export const PAGE_SIZE=24;

/** Stock is informational until checkout validates and reserves quantities. */
export function stockLabel(inStock:unknown){return inStock===true?'متوفر في المخزون':inStock===false?'نفد المخزون':'التوفر غير مؤكد';}
