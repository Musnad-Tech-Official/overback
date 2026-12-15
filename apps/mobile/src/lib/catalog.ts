export type {Category,Region,CurrencyOption,Offer} from '@overback/types';
export {currencyLabels,formatCatalogPrice,normalizeCatalogSearch} from '@overback/utils';
export const PAGE_SIZE=24;
export function stockLabel(inStock:unknown){return inStock===true?'متوفر في المخزون':inStock===false?'نفد المخزون':'التوفر غير مؤكد';}
