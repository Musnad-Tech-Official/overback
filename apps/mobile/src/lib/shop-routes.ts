import {normalizeCatalogSearch} from '@overback/utils';
export type AccountPage='menu'|'profile'|'orders'|'addresses'|'appearance'|'support'|'notifications'|'information'|'security'|'sessions'|'contacts'|'referrals'|'privacy';
export type BrowseSort='new'|'low'|'high'|'latest'|'popular'|'rating'|'discount';
export function brandBound(v:unknown):string|undefined{return typeof v==='string'&&v.trim().length>0&&v.trim().length<=100&&!/[\u0000-\u001f\u007f]/.test(v)?v.trim():undefined;}
export type ShopTab='home'|'categories'|'favorites'|'cart'|'account';
export const shopPaths={home:'/',categories:'/browse',favorites:'/favorites',cart:'/cart',account:'/my-shop'} as const;
export function shopId(v:unknown):string|null{return typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v)?v.toLowerCase():null;}
export function priceBound(v:unknown):string|undefined{return typeof v==='string'&&/^\d{1,12}(\.\d{1,2})?$/.test(v)?v:undefined;}
export function attributeBound(v:unknown):string|undefined{return typeof v==='string'&&v.trim().length>0&&v.trim().length<=80&&!/[\u0000-\u001f\u007f]/.test(v)?v.trim():undefined;}
export function browseParams(p:Record<string,unknown>){
 const category=shopId(p.category),query=typeof p.q==='string'?normalizeCatalogSearch(p.q):'',sort:BrowseSort=p.sort==='low'||p.sort==='high'?p.sort:process.env.EXPO_PUBLIC_OVERBACK_BROWSE_V3_ENABLED==='true'&&(p.sort==='latest'||p.sort==='popular'||p.sort==='rating'||p.sort==='discount')?p.sort:'new',inStock=p.stock==='1';
 const min=priceBound(p.min),max=priceBound(p.max),valid=!min||!max||Number(min)<=Number(max);
 const attrs=process.env.EXPO_PUBLIC_OVERBACK_VARIANT_ATTRIBUTES_ENABLED==='true'?{color:attributeBound(p.color),size:attributeBound(p.size),capacity:attributeBound(p.capacity),material:attributeBound(p.material)}:{};
 const brand=process.env.EXPO_PUBLIC_OVERBACK_BROWSE_V3_ENABLED==='true'?brandBound(p.brand):undefined;
 return {category,query,sort,inStock,...(brand?{brand}:{}),...attrs,allProducts:p.all==='1'||!!query||!!brand||inStock||!!(valid&&(min||max))||Object.values(attrs).some(Boolean),...(valid&&min?{min}:{}),...(valid&&max?{max}:{})};
}
export function accountParam(v:unknown):AccountPage{return v==='profile'||v==='orders'||v==='addresses'||v==='appearance'||v==='security'||v==='contacts'||(v==='sessions'&&process.env.EXPO_PUBLIC_OVERBACK_SESSION_LIST_ENABLED==='true')||(v==='referrals'&&process.env.EXPO_PUBLIC_OVERBACK_REFERRALS_ENABLED==='true')||(v==='privacy'&&process.env.EXPO_PUBLIC_OVERBACK_ACCOUNT_DELETION_REQUESTS_ENABLED==='true')||(v==='information'&&process.env.EXPO_PUBLIC_OVERBACK_STORE_INFORMATION_ENABLED==='true')||(v==='support'&&process.env.EXPO_PUBLIC_OVERBACK_SUPPORT_ENABLED==='true')||(v==='notifications'&&process.env.EXPO_PUBLIC_OVERBACK_NOTIFICATIONS_ENABLED==='true')?v:'menu';}
export function browseHref(p:Omit<ReturnType<typeof browseParams>,'brand'>&{brand?:string}){
 return {pathname:'/browse' as const,params:{...(p.category?{category:p.category}:{}),...(p.query?{q:p.query}:{}),...(p.sort!=='new'?{sort:p.sort}:{}),...(p.inStock?{stock:'1'}:{}),...(p.min?{min:p.min}:{}),...(p.max?{max:p.max}:{}),...(p.brand?{brand:p.brand}:{}),...(p.color?{color:p.color}:{}),...(p.size?{size:p.size}:{}),...(p.capacity?{capacity:p.capacity}:{}),...(p.material?{material:p.material}:{}),...(p.allProducts?{all:'1'}:{})}};
}

export function accountReturnParams(section:unknown,status:unknown){
 const page=accountParam(section);
 const allowed=page!=='menu'&&page!=='appearance'&&page!=='information';
 const orderStatus=typeof status==='string'&&['pending_confirmation','confirmed','preparing','ready_for_dispatch','out_for_delivery','delivery_failed','delivered','returned_to_warehouse','cancelled'].includes(status)?status:undefined;
 return allowed?{section:page,...(page==='orders'&&orderStatus?{status:orderStatus}:{})}:{};
}

export type StoreInformationSlug='about'|'privacy'|'terms'|'returns'|'delivery';
export function storeInformationSlug(v:unknown):StoreInformationSlug|undefined{return v==='about'||v==='privacy'||v==='terms'||v==='returns'||v==='delivery'?v:undefined}
