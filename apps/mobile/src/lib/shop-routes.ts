import {normalizeCatalogSearch} from '@overback/utils';
export type AccountPage='menu'|'profile'|'orders'|'addresses'|'appearance';
export type BrowseSort='new'|'low'|'high';
export type ShopTab='home'|'categories'|'favorites'|'cart'|'account';
export const shopPaths={home:'/',categories:'/browse',favorites:'/favorites',cart:'/cart',account:'/my-shop'} as const;
export function shopId(v:unknown):string|null{return typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v)?v.toLowerCase():null;}
export function priceBound(v:unknown):string|undefined{return typeof v==='string'&&/^\d{1,12}(\.\d{1,2})?$/.test(v)?v:undefined;}
export function browseParams(p:Record<string,unknown>){
 const category=shopId(p.category),query=typeof p.q==='string'?normalizeCatalogSearch(p.q):'',sort:BrowseSort=p.sort==='low'||p.sort==='high'?p.sort:'new',inStock=p.stock==='1';
 const min=priceBound(p.min),max=priceBound(p.max),valid=!min||!max||Number(min)<=Number(max);
 return {category,query,sort,inStock,allProducts:p.all==='1'||!!query||inStock||!!(valid&&(min||max)),...(valid&&min?{min}:{}),...(valid&&max?{max}:{})};
}
export function accountParam(v:unknown):AccountPage{return v==='profile'||v==='orders'||v==='addresses'||v==='appearance'?v:'menu';}
export function browseHref(p:ReturnType<typeof browseParams>){
 return {pathname:'/browse' as const,params:{...(p.category?{category:p.category}:{}),...(p.query?{q:p.query}:{}),...(p.sort!=='new'?{sort:p.sort}:{}),...(p.inStock?{stock:'1'}:{}),...(p.min?{min:p.min}:{}),...(p.max?{max:p.max}:{}),...(p.allProducts?{all:'1'}:{})}};
}
