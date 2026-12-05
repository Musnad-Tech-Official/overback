import type {SupabaseClient} from '@supabase/supabase-js';
import type {Currency} from '@overback/types';
import {categorySchema,regionSchema,currencyOptionSchema,offerSchema,currencySchema} from '@overback/validation';
export const PAGE_SIZE=24;
export const OFFER_FIELDS='variant_id,product_id,category_id,category_name,product_name,variant_name,description,image_url,region_id,currency_code,price_yer,display_price,rate_id,in_stock';
export const catalogKeys={meta:['catalog','meta'] as const,rates:(region:string|null)=>['catalog','rates',region] as const,offers:(options:unknown)=>['catalog','offers',options] as const,cart:(region:string|null,currency:Currency,ids:string[])=>['catalog','cart',region,currency,ids] as const};
export async function loadCatalogMeta(client:SupabaseClient,signal:AbortSignal){
 const [r,c,u]=await Promise.all([client.from('pricing_regions').select('id,name_ar').eq('active',true).order('name_ar').abortSignal(signal),client.from('catalog_categories').select('id,name_ar,sort_order').eq('active',true).order('sort_order').order('id').abortSignal(signal),client.from('currencies').select('code,name_ar').eq('enabled',true).order('code').abortSignal(signal)]);
 if(r.error||c.error||u.error)throw Error('catalog metadata');
 return {regions:regionSchema.array().parse(r.data??[]),categories:categorySchema.array().parse(c.data??[]),currencies:currencyOptionSchema.array().parse(u.data??[])};
}
export async function loadRates(client:SupabaseClient,regionId:string,signal:AbortSignal){
 const {data,error}=await client.from('current_exchange_rates').select('currency_code').eq('region_id',regionId).abortSignal(signal);
 if(error)throw error;return (data??[]).map(r=>currencySchema.parse(r.currency_code));
}
type Options={regionId:string;currency:Currency;category:string|null;search:string;sort:'new'|'low'|'high';favorites:string[]|null};
export async function loadOffers(client:SupabaseClient,o:Options,offset:number,signal:AbortSignal){
 let q=client.from('catalog_offers').select(OFFER_FIELDS).eq('region_id',o.regionId).eq('currency_code',o.currency);
 if(o.favorites!==null)q=q.in('variant_id',o.favorites);
 else {if(o.category)q=q.eq('category_id',o.category);if(o.search)q=q.ilike('search_text','%'+o.search+'%');}
 if(o.sort!=='new')q=q.order('price_sort',{ascending:o.sort==='low'});
 const {data,error}=await q.order('variant_id').range(offset,offset+PAGE_SIZE).abortSignal(signal);
 if(error)throw error;const rows=offerSchema.array().parse(data??[]);
 return {rows:rows.slice(0,PAGE_SIZE),next:rows.length>PAGE_SIZE?offset+PAGE_SIZE:undefined};
}
export async function loadCartOffers(client:SupabaseClient,regionId:string,currency:Currency,ids:string[],signal:AbortSignal){
 const {data,error}=await client.from('catalog_offers').select(OFFER_FIELDS).eq('region_id',regionId).eq('currency_code',currency).in('variant_id',ids).abortSignal(signal);
 if(error)throw error;return offerSchema.array().parse(data??[]);
}
