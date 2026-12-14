import {variantAttributeFields,variantAttributeInputSchema,catalogImageUrlSchema,productGallerySchema,productSpecsSchema,idSchema,wholeYER,deliveryFeeSchema,exchangeRateSchema} from '@overback/validation';
export const sections=['regions','currencies','rates','categories','products','variants','prices','delivery'] as const;
export type Section=typeof sections[number];
export const tables:Record<Section,string>={regions:'pricing_regions',currencies:'currencies',rates:'current_exchange_rates',categories:'catalog_categories',products:'catalog_products',variants:'catalog_variants',prices:'catalog_prices',delivery:'delivery_areas'};
export const sectionLabels:Record<Section,string>={regions:'مناطق التسعير',currencies:'العملات',rates:'أسعار الصرف',categories:'التصنيفات',products:'المنتجات',variants:'خيارات المنتجات',prices:'أسعار البيع',delivery:'مناطق ورسوم التوصيل'};
export function sectionOf(value:unknown):Section{return sections.includes(value as Section)?value as Section:'products';}
export function canManageCatalog(role:string){return role==='owner'||role==='admin';}
export function validId(value:string){return idSchema.safeParse(value).success;}
type Mutation={table:string;values:Record<string,string|number|boolean|null|string[]>;key?:Record<string,string>};
export function parseCatalogMutation(form:FormData):Mutation|null{
 const raw=form.get('section');if(typeof raw!=='string'||!sections.includes(raw as Section))return null;
 const section=raw as Section;
 const get=(key:string)=>String(form.get(key)??'').trim();
 const name=get('name_ar'),active=get('active')==='true',id=get('id');
 const text=(s:string,max:number)=>s.length>0&&s.length<=max;
 const validActive=['true','false'].includes(get('active'));
 const idKey=id?{id}:undefined;
 if(id&&!validId(id))return null;
 const table=tables[section];
 if(section==='regions'){
  const code=get('code');if(!text(name,100)||!validActive||(!id&&!/^[a-z][a-z0-9_-]{1,39}$/.test(code)))return null;
  return {table,key:idKey,values:{name_ar:name,active,...(!id?{code}:{})}};
 }
 if(section==='delivery'){
  const region_id=get('region_id'),fee=get('fee_yer');if(!validId(region_id)||!text(name,100)||!validActive||!deliveryFeeSchema.safeParse(fee).success)return null;
  return {table,key:idKey,values:{name_ar:name,fee_yer:fee,active,...(!id?{region_id}:{})}};
 }
 if(section==='currencies'){
  const code=get('currency_code');if(!['YER','SAR','USD'].includes(code)||!validActive||(code==='YER'&&!active))return null;
  return {table,key:{code},values:{enabled:active}};
 }
 if(section==='rates'){
  const region_id=get('region_id'),currency_code=get('currency_code'),rate=get('yer_per_unit');
  if(!validId(region_id)||!['SAR','USD'].includes(currency_code)||!exchangeRateSchema.safeParse(rate).success)return null;
  return {table,key:get('edit')==='true'?{region_id,currency_code}:undefined,values:{yer_per_unit:rate,...(get('edit')==='true'?{}:{region_id,currency_code})}};
 }
 if(section==='categories'){
  const sort=get('sort_order');if(!text(name,100)||!validActive||!/^\d{1,6}$/.test(sort)||Number(sort)>100000)return null;
  const image=get('image_url');if(image&&!catalogImageUrlSchema.safeParse(image).success)return null;
  const compare=get('comparison_enabled');if(form.has('comparison_enabled')&&(process.env.OVERBACK_COMPARISON_ENABLED!=='true'||!['true','false'].includes(compare)))return null;
  return {table,key:idKey,values:{name_ar:name,sort_order:Number(sort),active,...(form.has('image_url')?{image_url:image||null}:{}),...(form.has('comparison_enabled')?{comparison_enabled:compare==='true'}:{})}};
 }
 if(section==='products'){
  const category_id=get('category_id'),description=get('description'),image=get('image_url'),brand=get('brand_name');
  if(form.has('brand_name')&&(process.env.OVERBACK_SEARCH_V2_ENABLED!=='true'||brand.length>100||/[\u0000-\u001f\u007f]/.test(brand)))return null;
  if(!validId(category_id)||!text(name,180)||!validActive||description.length>4000||image.length>2048)return null;
  if(image&&!catalogImageUrlSchema.safeParse(image).success)return null;
  const lines=(key:string)=>get(key).split(/\r?\n/).map(v=>v.trim()).filter(Boolean);
  const gallery=productGallerySchema.safeParse(lines('gallery_urls')),specs=productSpecsSchema.safeParse(lines('specifications'));
  if(!gallery.success||!specs.success)return null;
  return {table,key:idKey,values:{category_id,name_ar:name,description,image_url:image||null,active,...(form.has('brand_name')?{brand_name:brand||null}:{}),...(form.has('gallery_urls')?{gallery_urls:gallery.data}:{}),...(form.has('specifications')?{specifications:specs.data}:{})}};
 }
 if(section==='variants'){
  const product_id=get('product_id'),sku=get('sku'),barcode=get('barcode');
  if((!id&&!validId(product_id))||!text(name,120)||!validActive||! /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(sku)||(barcode&&!/^[0-9A-Za-z_-]{1,64}$/.test(barcode)))return null;
  const hasAttributes=variantAttributeFields.some(key=>form.has(key));
  const attrs=variantAttributeInputSchema.safeParse(Object.fromEntries(variantAttributeFields.map(key=>[key,get(key)||null])));
  if(hasAttributes&&(!attrs.success||process.env.OVERBACK_VARIANT_ATTRIBUTES_ENABLED!=='true'||!variantAttributeFields.every(key=>form.has(key))))return null;
  const hasMedia=form.has('variant_image_url')||form.has('color_hex');const image=get('variant_image_url'),hex=get('color_hex');
  if(hasMedia&&(process.env.OVERBACK_VARIANT_PRESENTATION_ENABLED!=='true'||!form.has('variant_image_url')||!form.has('color_hex')||(image&&!catalogImageUrlSchema.safeParse(image).success)||(hex&&!/^#[0-9a-fA-F]{6}$/.test(hex))))return null;
  return {table,key:idKey,values:{name_ar:name,sku,barcode:barcode||null,active,...(!id?{product_id}:{}),...(hasAttributes&&attrs.success?attrs.data:{}),...(hasMedia?{image_url:image||null,color_hex:hex||null}:{})}};
 }
 const variant_id=get('variant_id'),region_id=get('region_id'),price=get('price_yer');
 if(!validId(variant_id)||!validId(region_id)||!validActive||!wholeYER.safeParse(price).success)return null;
 return {table,key:get('edit')==='true'?{variant_id,region_id}:undefined,values:{price_yer:price,active,...(get('edit')==='true'?{}:{variant_id,region_id})}};
}

/** Settings edit concurrency tokens: compare the exact rendered record before overwriting. */
export function isPricingSetting(section:Section):boolean{return ['regions','currencies','rates','delivery'].includes(section);}
export function pricingEditSnapshot(section:Section,row:Record<string,unknown>):Record<string,string|boolean>|null{
 const name=row.name_ar,active=row.active;
 if(section==='regions'||section==='delivery'){
  if(typeof name!=='string'||!name.trim()||name.length>100||typeof active!=='boolean')return null;
  if(section==='regions')return {name_ar:name,active};
  const fee=deliveryFeeSchema.safeParse(String(row.fee_yer??''));
  if(!fee.success)return null;
  return {name_ar:name,active,fee_yer:fee.data};
 }
 if(section==='currencies')return typeof row.enabled==='boolean'?{enabled:row.enabled}:null;
 if(section==='rates')return typeof row.rate_id==='string'&&validId(row.rate_id)?{rate_id:row.rate_id}:null;
 return null;
}
export function parsePricingEditSnapshot(section:Section,raw:FormDataEntryValue|null):Record<string,string|boolean>|null{
 if(typeof raw!=='string'||raw.length>1000)return null;
 try{
  const row=JSON.parse(raw);
  if(!row||typeof row!=='object'||Array.isArray(row))return null;
  const snapshot=pricingEditSnapshot(section,row);
  return snapshot&&Object.keys(row).length===Object.keys(snapshot).length&&Object.keys(snapshot).every(k=>Object.hasOwn(row,k))?snapshot:null;
 }catch{return null}
}

/** Exact optimistic token for a single regional price. No cross-region updates. */
export function priceEditSnapshot(row:Record<string,unknown>):{price_yer:string;active:boolean}|null{
 const price=wholeYER.safeParse(String(row.price_yer??''));
 return price.success&&typeof row.active==='boolean'?{price_yer:price.data,active:row.active}:null;
}
export function parsePriceEditSnapshot(raw:FormDataEntryValue|null){
 if(typeof raw!=='string'||raw.length>160)return null;
 try{const row=JSON.parse(raw);return row&&typeof row==='object'&&!Array.isArray(row)&&Object.keys(row).length===2?priceEditSnapshot(row):null}catch{return null}
}
