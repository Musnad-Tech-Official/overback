/** Check the exact offer the customer reviewed against the current regional catalog.
 * A successful check does not reserve inventory or replace checkout validation.
 */
type OfferSnapshot={variant_id:string;product_id:string;region_id:string;currency_code:string;display_price:string;price_yer:string;in_stock:boolean};
export function reviewedOfferStatus(reviewed:OfferSnapshot,current:OfferSnapshot|undefined):'unavailable'|'changed'|'ready'{
 if(!current||!current.in_stock||current.variant_id!==reviewed.variant_id||current.product_id!==reviewed.product_id||current.region_id!==reviewed.region_id||current.currency_code!==reviewed.currency_code)return 'unavailable';
 if(current.display_price!==reviewed.display_price||current.price_yer!==reviewed.price_yer)return 'changed';
 return 'ready';
}
