import type {Offer} from '@overback/types';
import {normalizeCatalogSearch} from '@overback/utils';
// Prefer a sellable representative among loaded matching variants, preserving product position.
// This does not infer stock or variant counts beyond the fetched pages.
export function representativeOffers(offers:readonly Offer[]):Offer[]{
 const products=new Map<string,Offer>();
 for(const offer of offers){const previous=products.get(offer.product_id);if(!previous||(!previous.in_stock&&offer.in_stock))products.set(offer.product_id,offer);}
 return [...products.values()];
}
export function recentSearches(previous:unknown,query?:string):string[]{
 const values=Array.isArray(previous)?previous:[];
 return [...new Set([query,...values].filter((v):v is string=>typeof v==='string').map(normalizeCatalogSearch).filter(Boolean))].slice(0,8);
}
