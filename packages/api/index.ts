import {browseCatalogResultSchema,homePriceReductionSchema} from '@overback/validation';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {Currency,CartLine} from '@overback/types';
import {manualOrderQuoteInputSchema,manualOrderInputSchema,posSearchInputSchema,posSearchRowSchema,posQuoteInputSchema,posQuoteSchema,posSaleInputSchema,posCashOptionsSchema,posReceiptSchema,posReceiptRowSchema,posPageSchema} from '@overback/validation';
import {courierWorkspaceSummarySchema,accountingReadinessSchema,accountingEnableSchema,openingPostSchema,financeAccountTransitionSchema,accountedSettlementInputSchema,settlementCashOptionsSchema,financeAccountDetailSchema,financeDestinationLinkSchema,financeLinkInputSchema,openingRateOptionSchema,openingProposalSchema,openingPrepareSchema,openingDecisionSchema,openingRevokeSchema,financeSubaccountSchema,financeSubaccountInputSchema,openingPreviewSchema,financeSupplierSchema,trialBalanceSchema,courierQueueRowSchema,deliveryInputSchema,deliveryOutcomeSchema,collectionQueueRowSchema,settlementInputSchema,dispatchStatusSchema,dispatchQueueRowSchema,dispatchActionSchema,courierOptionSchema,preparationActionSchema,deliveryAssignmentSchema,paymentDestinationSchema,transferViewSchema,transferStatusSchema,transferReviewSchema,homeBannerSchema,productContentSchema,deliveryAreaFeeSchema,orderViewSchema,recentOrderSummarySchema,codOrderStatusSchema,orderActionSchema,checkoutHoldSchema,categorySchema,regionSchema,currencyOptionSchema,offerSchema,currencySchema,deliveryAreaSchema,customerAddressSchema,addressInputSchema,quoteSchema,checkoutLinesSchema,idSchema} from '@overback/validation';
export const PAGE_SIZE=24;
export const OFFER_FIELDS='variant_id,product_id,category_id,category_name,product_name,variant_name,description,image_url,region_id,currency_code,price_yer,display_price,rate_id,in_stock';
export const catalogKeys={meta:['catalog','meta'] as const,rates:(region:string|null)=>['catalog','rates',region] as const,offers:(options:unknown)=>['catalog','offers',options] as const,cart:(region:string|null,currency:Currency,ids:string[])=>['catalog','cart',region,currency,ids] as const};
export async function loadComparisonCategories(client:SupabaseClient,signal:AbortSignal){
 const {data,error}=await client.from('catalog_categories').select('id').eq('active',true).eq('comparison_enabled',true).abortSignal(signal);
 if(error)throw error;return (data??[]).map(row=>idSchema.parse(row.id));
}
export async function loadCatalogMeta(client:SupabaseClient,signal:AbortSignal){
 const [r,c,u]=await Promise.all([client.from('pricing_regions').select('id,name_ar').eq('active',true).order('name_ar').abortSignal(signal),client.from('catalog_categories').select('id,name_ar,sort_order,image_url').eq('active',true).order('sort_order').order('id').abortSignal(signal),client.from('currencies').select('code,name_ar').eq('enabled',true).order('code').abortSignal(signal)]);
 if(r.error||c.error||u.error)throw Error('catalog metadata');
 return {regions:regionSchema.array().parse(r.data??[]),categories:categorySchema.array().parse(c.data??[]),currencies:currencyOptionSchema.array().parse(u.data??[])};
}
export async function loadRates(client:SupabaseClient,regionId:string,signal:AbortSignal){
 const {data,error}=await client.from('current_exchange_rates').select('currency_code').eq('region_id',regionId).abortSignal(signal);
 if(error)throw error;return (data??[]).map(r=>currencySchema.parse(r.currency_code));
}
type Options={regionId:string;currency:Currency;category:string|null;search:string;sort:'new'|'low'|'high'|'latest'|'popular'|'rating'|'discount';brand?:string;browseV3?:boolean;signals?:boolean;reviews?:boolean;inStock?:boolean;min?:string;max?:string;color?:string;size?:string;capacity?:string;material?:string;favorites:string[]|null;enhancedSearch?:boolean};
export async function loadOffers(client:SupabaseClient,o:Options,offset:number,signal:AbortSignal){
 if(o.browseV3&&o.favorites===null){
  if(!Number.isSafeInteger(offset)||offset<0||offset>2147483647)throw Error('invalid browse page');
  const {data,error}=await client.rpc('overback_browse_catalog',{p_region:idSchema.parse(o.regionId),p_currency:currencySchema.parse(o.currency),p_search:o.search,p_category:o.category?idSchema.parse(o.category):null,p_in_stock:o.inStock??false,p_min:o.min??null,p_max:o.max??null,p_brand:o.brand??null,p_color:o.color??null,p_size:o.size??null,p_capacity:o.capacity??null,p_material:o.material??null,p_sort:o.sort,p_offset:offset,p_signals:o.signals??false,p_reviews:o.reviews??false}).abortSignal(signal);
  if(error)throw error;const result=browseCatalogResultSchema.parse(data);return {...result,next:offset+result.rows.length<result.total&&result.rows.length>0?offset+result.rows.length:undefined};
 }
 const attrs=[['color_ar',o.color],['size_ar',o.size],['capacity_ar',o.capacity],['material_ar',o.material]] as const;
 const filtered=attrs.some(([,v])=>v!==undefined);
 let q=client.from(filtered?'catalog_offers_with_attributes':'catalog_offers').select(OFFER_FIELDS).eq('region_id',o.regionId).eq('currency_code',o.currency);
 for(const [key,value] of attrs){if(value!==undefined){if(!value.trim()||value.trim().length>80||/[\u0000-\u001f\u007f]/.test(value))throw Error('invalid attribute filter');q=q.eq(key,value.trim());}}
 if(o.favorites!==null)q=q.in('variant_id',o.favorites);
 else {if(o.category)q=q.eq('category_id',o.category);if(o.search)q=q.ilike('search_text','%'+o.search+'%');}
 if(o.inStock)q=q.eq('in_stock',true);
 const bound=/^\d{1,12}(\.\d{1,2})?$/;
 if(o.min!==undefined){if(!bound.test(o.min))throw Error('invalid minimum price');q=q.gte('price_sort',o.min);}
 if(o.max!==undefined){if(!bound.test(o.max))throw Error('invalid maximum price');q=q.lte('price_sort',o.max);}
 if(o.min&&o.max&&Number(o.min)>Number(o.max))throw Error('invalid price range');
 if(o.enhancedSearch&&o.search&&o.favorites===null){
  if(!Number.isSafeInteger(offset)||offset<0||offset>2147483647||o.search.length>100)throw Error('invalid search page');
  const {data,error}=await client.rpc('overback_search_catalog_offers',{p_region:idSchema.parse(o.regionId),p_currency:currencySchema.parse(o.currency),p_search:o.search,p_category:o.category?idSchema.parse(o.category):null,p_in_stock:o.inStock??false,p_min:o.min??null,p_max:o.max??null,p_color:o.color?.trim()??null,p_size:o.size?.trim()??null,p_capacity:o.capacity?.trim()??null,p_material:o.material?.trim()??null,p_sort:o.sort,p_offset:offset}).abortSignal(signal);
  if(error)throw error;const rows=offerSchema.array().max(PAGE_SIZE+1).parse(data);
  return {rows:rows.slice(0,PAGE_SIZE),next:rows.length>PAGE_SIZE?offset+PAGE_SIZE:undefined};
 }
 if(o.sort==='low'||o.sort==='high')q=q.order('price_sort',{ascending:o.sort==='low'});
 const {data,error}=await q.order('variant_id').range(offset,offset+PAGE_SIZE).abortSignal(signal);
 if(error)throw error;const rows=offerSchema.array().parse(data??[]);
 return {rows:rows.slice(0,PAGE_SIZE),next:rows.length>PAGE_SIZE?offset+PAGE_SIZE:undefined};
}
/** Newly created public products, not UUID order or fabricated popularity.
 * The bounded discovery window is filtered by actual region/currency availability.
 */
export async function loadNewArrivalOffers(client:SupabaseClient,regionId:string,currency:Currency,signal:AbortSignal){
 const region=idSchema.parse(regionId),code=currencySchema.parse(currency);
 const {data,error}=await client.from('catalog_products').select('id').eq('active',true).gte('created_at',new Date(Date.now()-30*86400000).toISOString()).order('created_at',{ascending:false}).order('id').limit(24).abortSignal(signal);
 if(error)throw error;
 const ids=(data??[]).map(row=>idSchema.parse(row.id));
 if(!ids.length)return [];
 const offers=await client.from('catalog_offers').select(OFFER_FIELDS).eq('region_id',region).eq('currency_code',code).eq('in_stock',true).in('product_id',ids).order('product_id').order('price_sort').order('variant_id').limit(200).abortSignal(signal);
 if(offers.error)throw offers.error;
 const rows=offerSchema.array().parse(offers.data??[]);
 return ids.flatMap(id=>{const first=rows.find(row=>row.product_id===id);return first?[first]:[]}).slice(0,6);
}

export async function loadHomeManualOffers(client:SupabaseClient,regionId:string,currency:Currency,productIds:string[],inStock:boolean,signal:AbortSignal){
 const ids=idSchema.array().max(12).parse(productIds);if(!ids.length)return [];
 let q=client.from('catalog_offers').select(OFFER_FIELDS).eq('region_id',idSchema.parse(regionId)).eq('currency_code',currencySchema.parse(currency)).in('product_id',ids);
 if(inStock)q=q.eq('in_stock',true);
 const {data,error}=await q.order('product_id').order('in_stock',{ascending:false,nullsFirst:false}).order('price_sort').order('variant_id').limit(200).abortSignal(signal);
 if(error)throw error;const rows=offerSchema.array().parse(data??[]);
 return ids.flatMap(id=>{const row=rows.find(o=>o.product_id===id);return row?[row]:[]});
}
export async function loadHomeBestsellers(client:SupabaseClient,regionId:string,currency:Currency,signal:AbortSignal){
 const region=idSchema.parse(regionId),code=currencySchema.parse(currency);
 const response=await client.rpc('overback_home_bestsellers',{p_region:region}).abortSignal(signal);
 if(response.error)throw response.error;
 const ids=idSchema.array().max(12).parse(response.data);
 if(new Set(ids).size!==ids.length)throw Error('duplicate bestseller');
 if(!ids.length)return [];
 const offers=await client.from('catalog_offers').select(OFFER_FIELDS).eq('region_id',region).eq('currency_code',code).eq('in_stock',true).in('product_id',ids).order('product_id').order('price_sort').order('variant_id').limit(200).abortSignal(signal);
 if(offers.error)throw offers.error;
 const rows=offerSchema.array().parse(offers.data??[]);
 return ids.flatMap(id=>{const row=rows.find(o=>o.product_id===id&&o.region_id===region&&o.currency_code===code&&o.in_stock);return row?[row]:[]}).slice(0,6);
}
export async function loadHomePriceReductions(client:SupabaseClient,regionId:string,signal:AbortSignal){
 const region=idSchema.parse(regionId);
 const result=await client.rpc('overback_home_price_reductions',{p_region:region}).abortSignal(signal);
 if(result.error)throw result.error;
 const rows=homePriceReductionSchema.array().max(24).parse(result.data);
 if(new Set(rows.map(row=>row.variant_id)).size!==rows.length)throw Error('duplicate price reduction');
 if(!rows.length)return [];
 const offers=await loadCartOffers(client,region,'YER',rows.map(row=>row.variant_id),signal);
 return rows.flatMap(row=>{const offer=offers.find(o=>o.variant_id===row.variant_id&&o.region_id===region&&o.currency_code==='YER'&&o.in_stock&&o.price_yer===row.current_yer&&o.display_price===row.current_yer);return offer?[{offer,previousYER:row.previous_yer}]:[]});
}

export async function loadCartOffers(client:SupabaseClient,regionId:string,currency:Currency,ids:string[],signal:AbortSignal){
 const {data,error}=await client.from('catalog_offers').select(OFFER_FIELDS).eq('region_id',regionId).eq('currency_code',currency).in('variant_id',ids).abortSignal(signal);
 if(error)throw error;return offerSchema.array().parse(data??[]);
}

export const checkoutKeys={addresses:(userId:string|undefined,regionId:string)=>['checkout','addresses',userId,regionId] as const};
export async function loadAddresses(client:SupabaseClient,userId:string,regionId:string,signal:AbortSignal,withKinds=false){
 const [a,d]=await Promise.all([client.from('delivery_areas').select('id,name_ar,region_id').eq('region_id',regionId).eq('active',true).order('name_ar').abortSignal(signal),client.from('customer_addresses').select(withKinds?'id,area_id,recipient,phone,details,address_kind':'id,area_id,recipient,phone,details').eq('user_id',userId).eq('active',true).order('created_at',{ascending:false}).limit(100).abortSignal(signal)]);
 if(a.error||d.error)throw Error('address load');
 return {areas:deliveryAreaSchema.array().parse(a.data??[]),addresses:customerAddressSchema.array().parse(d.data??[])};
}
export async function saveAddress(client:SupabaseClient,input:unknown){
 const {error}=await client.from('customer_addresses').insert(addressInputSchema.parse(input));
 if(error)throw error;
}
export async function createCheckoutAddress(client:SupabaseClient,input:unknown){
 const {data,error}=await client.from('customer_addresses').insert(addressInputSchema.parse(input)).select('id').single();if(error)throw error;return idSchema.parse(data?.id);
}
export async function replaceCustomerAddress(client:SupabaseClient,id:string,input:unknown){
 const address=addressInputSchema.parse(input);
 const {data,error}=await client.rpc(address.address_kind?'overback_replace_customer_address_v2':'overback_replace_customer_address',{p_address:idSchema.parse(id),p_area:address.area_id,p_recipient:address.recipient,p_phone:address.phone,p_details:address.details,...(address.address_kind?{p_kind:address.address_kind}:{})});
 if(error)throw error;return idSchema.parse(data);
}
export async function requestCheckoutQuote(client:SupabaseClient,addressId:string,regionId:string,currency:Currency,lines:CartLine[]){
 const {data,error}=await client.rpc('overback_checkout_quote',{p_address:idSchema.parse(addressId),p_currency:currencySchema.parse(currency),p_lines:checkoutLinesSchema.parse(lines).map(l=>({variant_id:l.variantId,quantity:l.quantity}))});
 if(error)throw error;
 const quote=quoteSchema.parse(data);
 if(quote.address_id!==addressId||quote.region_id!==regionId||quote.currency!==currency)throw Error('quote identity mismatch');
 return quote;
}

export * from './email-flows.ts';

export async function reserveCheckout(client:SupabaseClient,requestId:string,addressId:string,currency:Currency,lines:CartLine[],expected:unknown){
 const quote=quoteSchema.parse(expected);
 if(quote.address_id!==addressId||quote.currency!==currency)throw Error('quote identity mismatch');
 const {data,error}=await client.rpc('overback_reserve_checkout',{p_request_id:idSchema.parse(requestId),p_address:idSchema.parse(addressId),p_currency:currencySchema.parse(currency),p_lines:checkoutLinesSchema.parse(lines).map(l=>({variant_id:l.variantId,quantity:l.quantity})),p_expected_quote:quote});
 if(error)throw error;return checkoutHoldSchema.parse(data);
}
export async function loadCheckoutReadiness(client:SupabaseClient,signal:AbortSignal){
 const {data,error}=await client.rpc('overback_customer_checkout_ready').abortSignal(signal);
 if(error)throw error;
 if(typeof data!=='boolean')throw Error('checkout readiness response invalid');
 return data;
}
export async function loadActiveCheckout(client:SupabaseClient,signal:AbortSignal,couponUserId?:string){
 const q=couponUserId?client.rpc('overback_active_checkout_v2',{p_user:idSchema.parse(couponUserId)}):client.rpc('overback_active_checkout');
 const {data,error}=await q.abortSignal(signal);
 if(error)throw error;return data===null?null:checkoutHoldSchema.parse(data);
}
export async function releaseCheckout(client:SupabaseClient,holdId:string){
 const {data,error}=await client.rpc('overback_release_checkout',{p_hold:idSchema.parse(holdId)});
 if(error||data!==true)throw Error('hold release failed');
}

export async function placeCodOrder(client:SupabaseClient,holdId:string){
 const {data,error}=await client.rpc('overback_place_cod_order',{p_hold:idSchema.parse(holdId)});
 if(error)throw error;return idSchema.parse(data);
}
export async function changeOrder(client:SupabaseClient,orderId:string,action:'confirm'|'cancel'){
 const {data,error}=await client.rpc('overback_change_order',{p_order:idSchema.parse(orderId),p_action:orderActionSchema.parse(action)});
 if(error)throw error;return codOrderStatusSchema.parse(data);
}

export const orderKeys={own:(userId:string)=>['orders','own',userId] as const,hold:(userId:string)=>['checkout','hold',userId] as const};
export const orderStatusLabels={pending_confirmation:'بانتظار التأكيد',confirmed:'تم التأكيد',preparing:'جاري التجهيز',ready_for_dispatch:'جاهز للشحن',out_for_delivery:'مع المندوب',delivery_failed:'تعذر التوصيل',delivered:'تم التسليم',returned_to_warehouse:'عاد للمخزن',cancelled:'ملغي'} as const;
/** Overview projection only: no address, quote, customer identity, or order-line joins. RLS is unchanged. */
export async function loadRecentOrderSummaries(client:SupabaseClient,includeReference:boolean,signal?:AbortSignal){
 const columns='id,status,created_at'+(includeReference?',order_number':'');
 let q=client.from('customer_orders').select(columns).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(5);
 if(signal)q=q.abortSignal(signal);
 const {data,error}=await q;if(error)throw error;
 return recentOrderSummarySchema.array().max(5).parse(data??[]);
}
export async function loadOrders(client:SupabaseClient,options:{userId?:string;page:number;status?:ReturnType<typeof codOrderStatusSchema.parse>;confirmable?:boolean;includeSource?:boolean;includeReference?:boolean;includeHistoricalMedia?:boolean;orderId?:string;staffSearch?:string;customerStatuses?:ReturnType<typeof codOrderStatusSchema.parse>[];customerReference?:string;customerProduct?:string;customerSort?:'newest'|'oldest'},signal?:AbortSignal){
 const page=Math.max(0,Math.min(10000,Math.trunc(options.page)));
 const size=20;
 let q=client.from('customer_orders').select('id,customer_id,status,payment_method,currency_code,quote,address_snapshot,created_at,customer_order_lines(variant_id,product_name,variant_name,sku,quantity'+(options.includeHistoricalMedia?',historical_image_path':'')+')'+(options.includeSource?',source':'')+(options.includeReference?',order_number':'')+(options.userId&&options.customerProduct?',matched_lines:customer_order_lines!inner(product_name)':'')).order('created_at',{ascending:!!options.userId&&options.customerSort==='oldest'}).order('id',{ascending:!!options.userId&&options.customerSort==='oldest'}).range(page*size,page*size+size);
 if(options.userId)q=q.eq('customer_id',idSchema.parse(options.userId));
 if(options.orderId)q=q.eq('id',idSchema.parse(options.orderId));
 if(options.confirmable&&!options.userId)q=q.eq('status','pending_confirmation').eq('overback_can_confirm',true);
 if(options.status)q=q.eq('status',codOrderStatusSchema.parse(options.status));
 if(options.userId&&options.customerStatuses?.length)q=q.in('status',codOrderStatusSchema.array().parse(options.customerStatuses));
 if(options.userId&&options.customerReference){const term=options.customerReference.trim().toLowerCase();if(options.includeReference&&/^ob-[1-9][0-9]{0,9}$/.test(term)&&Number(term.slice(3))<=2147483647)q=q.eq('order_number',Number(term.slice(3)));else if(idSchema.safeParse(term).success)q=q.eq('id',term);else if(/^[a-f0-9]{8}$/.test(term))q=q.gte('id',term+'-0000-0000-0000-000000000000').lte('id',term+'-ffff-ffff-ffff-ffffffffffff');else throw Error('invalid order reference');}
 if(options.userId&&options.customerProduct){const safe=options.customerProduct.trim().replace(/[\\%_*]/g,'').trim().slice(0,80);if(safe.length<2)throw Error('invalid product search');q=q.ilike('matched_lines.product_name','%'+safe+'%');}
 // Staff filter; existing RLS continues to enforce record access.
 if(options.staffSearch&&!options.userId){const term=options.staffSearch.trim().slice(0,80);if(options.includeReference&&/^ob-[1-9][0-9]{0,9}$/i.test(term)&&Number(term.slice(3))<=2147483647){q=q.eq('order_number',Number(term.slice(3)));}else if(/^[a-f0-9]{8}$/i.test(term)){const prefix=term.toLowerCase();q=q.gte('id',prefix+'-0000-0000-0000-000000000000').lte('id',prefix+'-ffff-ffff-ffff-ffffffffffff');}else if(idSchema.safeParse(term).success){q=q.eq('id',term);}else {const safe=term.replace(/[\\%_*]/g,'').trim();if(!safe)throw Error('invalid search');q=q.ilike(/^[+\d\s-]+$/.test(safe)?'address_snapshot->>phone':'address_snapshot->>recipient','%'+safe+'%');}}

 if(signal)q=q.abortSignal(signal);
 const {data,error}=await q;if(error)throw error;
 const rows=orderViewSchema.array().parse(data??[]);
 return {rows:rows.slice(0,size),more:rows.length>size};
}

export const productDetailKeys={detail:(productId:string,regionId:string,currency:Currency)=>['catalog','detail',productId,regionId,currency] as const};
export async function loadProductDetail(client:SupabaseClient,productId:string,regionId:string,currency:Currency,signal:AbortSignal,includeAttributes=false,includeCustomAttributes=false){
 const id=idSchema.parse(productId),region=idSchema.parse(regionId);
 const [offers,content,areas,attributes,custom]=await Promise.all([
  client.from('catalog_offers').select(OFFER_FIELDS).eq('product_id',id).eq('region_id',region).eq('currency_code',currencySchema.parse(currency)).order('variant_id').limit(200).abortSignal(signal),
  client.from('catalog_products').select('id,gallery_urls,specifications').eq('id',id).eq('active',true).abortSignal(signal).maybeSingle(),
  client.from('delivery_areas').select('id,name_ar,fee_yer:fee_yer::text').eq('region_id',region).eq('active',true).order('name_ar').limit(100).abortSignal(signal),
  includeAttributes?client.from('catalog_variants').select('id,color_ar,size_ar,capacity_ar,material_ar').eq('product_id',id).eq('active',true).limit(200).abortSignal(signal):Promise.resolve({data:[],error:null}),
  includeCustomAttributes?client.from('catalog_variants').select('id,custom_attributes').eq('product_id',id).eq('active',true).limit(200).abortSignal(signal):Promise.resolve({data:[],error:null})
 ]);
 if(offers.error||content.error||areas.error||attributes.error)throw Error('product detail load');
 const variants=offerSchema.array().parse(offers.data??[]);const details=content.data===null?null:productContentSchema.parse(content.data);
 return {variants,details,areas:deliveryAreaFeeSchema.array().parse(areas.data??[]),attributes:variantAttributeRowSchema.array().parse(attributes.data??[]),customAttributes:custom.error?[]:customVariantAttributeRowSchema.array().safeParse(custom.data??[]).data??[]};
}

export type HomeBanner=ReturnType<typeof homeBannerSchema.parse>;
export const homeBannerKeys={list:(regionId:string|null)=>['catalog','home-banners',regionId] as const};
export async function loadHomeBanners(client:SupabaseClient,regionId:string|null,signal:AbortSignal){
 let q=client.from('home_banners').select('id,title,subtitle,image_url,desktop_image_url,cta,target_kind,product_id,category_id,region_id,sort_order,active,starts_at,ends_at').eq('active',true);
 q=regionId?q.or('region_id.is.null,region_id.eq.'+idSchema.parse(regionId)):q.is('region_id',null);
 const {data,error}=await q.order('sort_order').order('id').limit(12).abortSignal(signal);
 if(error)throw error;
 return homeBannerSchema.array().parse(data??[]);
}
export async function loadBannerProduct(client:SupabaseClient,productId:string,regionId:string,currency:Currency,signal:AbortSignal){
 const {data,error}=await client.from('catalog_offers').select(OFFER_FIELDS).eq('product_id',idSchema.parse(productId)).eq('region_id',idSchema.parse(regionId)).eq('currency_code',currencySchema.parse(currency)).order('in_stock',{ascending:false}).order('price_sort').order('variant_id').limit(1).abortSignal(signal);
 if(error)throw error;
 return data?.length?offerSchema.parse(data[0]):null;
}

export const transferKeys={own:(userId:string,orderId:string)=>['payments',userId,orderId] as const,destinations:(userId:string,regionId:string,currency:Currency)=>['payments','destinations',userId,regionId,currency] as const};
export async function loadPaymentDestinations(client:SupabaseClient,regionId:string,currency:Currency,signal:AbortSignal){
 const fields='id,kind,provider,beneficiary,account_number,currency_code,region_id,instructions,active';
 const query=(columns:string)=>client.from('payment_destinations').select(columns).eq('active',true).eq('currency_code',currencySchema.parse(currency)).or('region_id.is.null,region_id.eq.'+idSchema.parse(regionId)).order('provider').limit(100).abortSignal(signal);
 let result=await query(fields+',logo_path');
 if(result.error?.code==='42703')result=await query(fields);
 if(result.error)throw result.error;return paymentDestinationSchema.array().parse(result.data??[]);
}
export async function placeTransferOrder(client:SupabaseClient,holdId:string,destinationId:string){
 const {data,error}=await client.rpc('overback_place_transfer_order',{p_hold:idSchema.parse(holdId),p_destination:idSchema.parse(destinationId)});if(error)throw error;return idSchema.parse(data);
}
const TRANSFER_FIELDS='order_id,destination_id,destination_snapshot,currency_code,expected_amount:expected_amount::text,status,proof_due_at,receipt_path,customer_reference,verified_reference,verified_amount:verified_amount::text,review_note';
export async function findCustomerOrderByHold(client:SupabaseClient,userId:string,holdId:string,signal:AbortSignal){
 const {data,error}=await client.from('customer_orders').select('id,customer_id').eq('customer_id',idSchema.parse(userId)).eq('hold_id',idSchema.parse(holdId)).abortSignal(signal).maybeSingle();if(error)throw error;if(!data)return null;if(data.customer_id!==userId)throw Error('order ownership mismatch');return idSchema.parse(data.id);
}
export async function loadPendingCustomerTransfers(client:SupabaseClient,userId:string,signal:AbortSignal){
 const {data,error}=await client.from('order_transfers').select('order_id,status,customer_orders!inner(customer_id,status)').eq('customer_orders.customer_id',idSchema.parse(userId)).eq('customer_orders.status','pending_confirmation').in('status',['awaiting_proof','submitted']).order('proof_due_at').limit(10).abortSignal(signal);
 if(error)throw error;return (data??[]).map(r=>({order_id:idSchema.parse(r.order_id),status:transferStatusSchema.parse(r.status)}));
}
export async function loadTransfer(client:SupabaseClient,orderId:string,signal:AbortSignal){
 const {data,error}=await client.from('order_transfers').select(TRANSFER_FIELDS).eq('order_id',idSchema.parse(orderId)).abortSignal(signal).maybeSingle();if(error)throw error;return data?transferViewSchema.parse(data):null;
}
const transferQueueSchema=transferViewSchema.extend({submitted_at:transferViewSchema.shape.proof_due_at.nullable(),reviewed_at:transferViewSchema.shape.proof_due_at.nullable()});
export async function loadTransferQueue(client:SupabaseClient,page:number,status?:ReturnType<typeof transferStatusSchema.parse>,orderId?:string,overdueBefore?:string){
 let q=client.from('order_transfers').select(TRANSFER_FIELDS+',submitted_at,reviewed_at');
 if(status)q=q.eq('status',transferStatusSchema.parse(status));
 if(orderId)q=q.eq('order_id',idSchema.parse(orderId));
 if(overdueBefore!==undefined){
  if(status!=='submitted'||orderId||!Number.isFinite(Date.parse(overdueBefore)))throw Error('invalid transfer review filter');
  q=q.lt('submitted_at',new Date(overdueBefore).toISOString());
 }
 q=(status==='submitted'?q.order('submitted_at',{ascending:true,nullsFirst:false}):q.order('proof_due_at',{ascending:false})).order('order_id').range(page*30,page*30+30);
 const {data,error}=await q;if(error)throw error;const rows=transferQueueSchema.array().parse(data??[]);return {rows:rows.slice(0,30),more:rows.length>30};
}
export async function reviewTransfer(client:SupabaseClient,input:unknown){
 const v=transferReviewSchema.parse(input);
 const {data,error}=await client.rpc('overback_review_transfer',{p_order:v.order_id,p_action:v.action,p_reference:v.action==='verify'?v.reference:null,p_amount:v.action==='verify'?v.amount:null,p_note:v.note});if(error)throw error;return transferStatusSchema.parse(data);
}
export async function submitTransfer(client:SupabaseClient,orderId:string,reference:string){
 const ref=reference.trim();if(!ref||ref.length>120)throw Error('invalid reference');
 const {data,error}=await client.rpc('overback_submit_transfer',{p_order:idSchema.parse(orderId),p_reference:ref});if(error)throw error;return transferStatusSchema.parse(data);
}

export async function receiptPresent(client:SupabaseClient,orderId:string,signal?:AbortSignal){
 let q=client.rpc('overback_receipt_present',{p_order:idSchema.parse(orderId)});
 if(signal)q=q.abortSignal(signal);
 const {data,error}=await q;
 if(error||typeof data!=='boolean')throw Error('receipt check failed');
 return data;
}

export async function listCouriers(client:SupabaseClient){const {data,error}=await client.rpc('overback_list_couriers');if(error)throw error;return courierOptionSchema.array().parse(data??[])}
export async function loadAssignments(client:SupabaseClient,ids:string[]){if(!ids.length)return [];const {data,error}=await client.from('delivery_assignments').select('order_id,courier_id,assigned_at').in('order_id',idSchema.array().parse(ids));if(error)throw error;return deliveryAssignmentSchema.array().parse(data??[])}
export async function prepareOrder(client:SupabaseClient,id:string,action:ReturnType<typeof preparationActionSchema.parse>,courier:string|null){const {data,error}=await client.rpc('overback_prepare_order',{p_order:idSchema.parse(id),p_action:preparationActionSchema.parse(action),p_courier:courier?idSchema.parse(courier):null});if(error)throw error;return codOrderStatusSchema.parse(data)}

export async function loadDispatchQueue(client:SupabaseClient,status:ReturnType<typeof dispatchStatusSchema.parse>,page:number){const {data,error}=await client.rpc('overback_dispatch_queue',{p_status:dispatchStatusSchema.parse(status),p_page:Math.max(0,Math.min(10000,Math.trunc(page)))});if(error)throw error;const rows=dispatchQueueRowSchema.array().parse(data);return {rows:rows.slice(0,20),more:rows.length>20}}
export async function changeDispatch(client:SupabaseClient,input:unknown){const a=dispatchActionSchema.parse(input);const result=a.action==='dispatch'?await client.rpc('overback_dispatch_order',{p_order:a.order_id}):await client.rpc('overback_return_dispatched_order',{p_order:a.order_id,p_reason:a.reason});if(result.error)throw result.error;return dispatchStatusSchema.parse(result.data)}

export async function loadCourierWorkspaceSummary(client:SupabaseClient){const {data,error}=await client.rpc('overback_courier_workspace_summary');if(error)throw error;return courierWorkspaceSummarySchema.parse(data)}
export async function loadCourierWorkspaceQueue(client:SupabaseClient,view:'all'|'tasks'|'history'|'cash',page:number){const {data,error}=await client.rpc('overback_courier_workspace_queue',{p_view:view,p_page:Math.max(0,Math.min(10000,Math.trunc(page)))});if(error)throw error;const rows=courierQueueRowSchema.array().parse(data);return {rows:rows.slice(0,20),more:rows.length>20}}
export async function loadCourierQueue(client:SupabaseClient,page:number){const {data,error}=await client.rpc('overback_courier_queue',{p_page:Math.max(0,Math.min(10000,Math.trunc(page)))});if(error)throw error;const rows=courierQueueRowSchema.array().parse(data);return {rows:rows.slice(0,20),more:rows.length>20}}
export async function recordDelivery(client:SupabaseClient,input:unknown){const v=deliveryInputSchema.parse(input);const {data,error}=await client.rpc('overback_record_delivery',{p_order:v.order_id,p_outcome:v.outcome,p_amount:v.amount,p_note:v.note});if(error)throw error;return deliveryOutcomeSchema.parse(data)}
export async function loadCollectionQueue(client:SupabaseClient,settled:boolean,page:number){const {data,error}=await client.rpc('overback_collection_queue',{p_settled:settled,p_page:Math.max(0,Math.min(10000,Math.trunc(page)))});if(error)throw error;const rows=collectionQueueRowSchema.array().parse(data);return {rows:rows.slice(0,20),more:rows.length>20}}
export async function settleCollection(client:SupabaseClient,input:unknown){const v=settlementInputSchema.parse(input);const {data,error}=await client.rpc('overback_settle_collection',{p_order:v.order_id,p_amount:v.amount,p_note:v.note});if(error||data!=='settled')throw Error('settlement failed');return data}

 
export async function loadTrialBalance(client:SupabaseClient){
 const {data,error}=await client.rpc('overback_trial_balance');if(error)throw error;
 return trialBalanceSchema.parse(data);
}

export async function loadFinanceSubaccounts(client:SupabaseClient,page:number){
 const {data,error}=await client.rpc('overback_finance_subaccounts',{p_page:Math.max(0,Math.min(10000,Math.trunc(page)))});
 if(error)throw error;const rows=financeSubaccountSchema.array().max(51).parse(data);return {rows:rows.slice(0,50),more:rows.length>50};
}
export async function loadOpeningPreview(client:SupabaseClient){
 const {data,error}=await client.rpc('overback_opening_preview');if(error)throw error;return openingPreviewSchema.parse(data);
}
export async function registerFinanceSubaccount(client:SupabaseClient,input:unknown){
 const v=financeSubaccountInputSchema.parse(input);
 const {data,error}=await client.rpc('overback_register_finance_subaccount',{p_id:v.id,p_kind:v.kind,p_label:v.label,p_identity_key:v.identity_key,p_currency:v.currency_code,p_supplier:v.supplier_id});
 if(error)throw error;return idSchema.parse(data);
}
export async function searchFinanceSuppliers(client:SupabaseClient,search:string){
 const {data,error}=await client.rpc('overback_finance_supplier_options',{p_search:search.trim().slice(0,100)});
 if(error)throw error;const rows=financeSupplierSchema.array().max(51).parse(data);return {rows:rows.slice(0,50),more:rows.length>50};
}


export async function loadOpeningProposals(client:SupabaseClient,page:number){
 const {data,error}=await client.rpc('overback_opening_proposals',{p_page:Math.min(10000,Math.max(0,Math.trunc(page)))});
 if(error)throw error;const rows=openingProposalSchema.array().max(21).parse(data);return {rows:rows.slice(0,20),more:rows.length>20};
}
export async function prepareOpening(client:SupabaseClient,input:unknown){
 const v=openingPrepareSchema.parse(input);const {data,error}=await client.rpc('overback_prepare_opening',{p_id:v.id,p_evidence:v.evidence,p_expected_stock:v.expected_stock,p_equity:v.equity,p_accounts:v.accounts});if(error)throw error;return idSchema.parse(data);
}
export async function decideOpening(client:SupabaseClient,input:unknown){
 const v=openingDecisionSchema.parse(input);const {data,error}=await client.rpc('overback_decide_opening',{p_id:v.id,p_decision:v.decision,p_note:v.note});if(error||data!==v.decision)throw Error('opening decision failed');return data;
}
export async function revokeOpening(client:SupabaseClient,input:unknown){
 const v=openingRevokeSchema.parse(input);const {data,error}=await client.rpc('overback_revoke_opening_approval',{p_id:v.id,p_note:v.note});if(error||data!=='revoked')throw Error('opening revocation failed');return data;
}

export async function loadOpeningRates(client:SupabaseClient,currency:'SAR'|'USD'){
 const {data,error}=await client.rpc('overback_opening_rate_options',{p_currency:currency});if(error)throw error;const rows=openingRateOptionSchema.array().max(101).parse(data);return {rows:rows.slice(0,100),more:rows.length>100};
}

export async function loadFinanceAccountDetails(client:SupabaseClient,page:number){
 const {data,error}=await client.rpc('overback_finance_account_details',{p_page:Math.min(10000,Math.max(0,Math.trunc(page)))});if(error)throw error;const rows=financeAccountDetailSchema.array().max(51).parse(data);return {rows:rows.slice(0,50),more:rows.length>50};
}
export async function loadFinanceDestinationLinks(client:SupabaseClient,page:number){
 const {data,error}=await client.rpc('overback_finance_destination_links',{p_page:Math.min(10000,Math.max(0,Math.trunc(page)))});if(error)throw error;const rows=financeDestinationLinkSchema.array().max(51).parse(data);return {rows:rows.slice(0,50),more:rows.length>50};
}
export async function linkFinanceDestination(client:SupabaseClient,input:unknown){
 const v=financeLinkInputSchema.parse(input);const {data,error}=await client.rpc('overback_link_finance_destination',{p_destination:v.destination_id,p_account:v.subaccount_id});if(error)throw error;return idSchema.parse(data);
}

export async function loadSettlementCashOptions(client:SupabaseClient){const {data,error}=await client.rpc('overback_settlement_cash_options');if(error)throw error;const v=settlementCashOptionsSchema.parse(data);return {enabled:v.enabled,accounts:v.accounts.slice(0,150),truncated:v.accounts.length>150};}
export async function settleAccountedCollection(client:SupabaseClient,input:unknown){const v=accountedSettlementInputSchema.parse(input);const {data,error}=await client.rpc('overback_settle_accounted_collection',{p_order:v.order_id,p_account:v.subaccount_id,p_amount:v.amount,p_note:v.note});if(error)throw error;if(data!=='settled')throw Error('accounted settlement failed');return data;}

export async function postApprovedOpening(client:SupabaseClient,input:unknown){const v=openingPostSchema.parse(input);const {data,error}=await client.rpc('overback_post_approved_opening',{p_id:v.id,p_note:v.note});if(error)throw error;return idSchema.parse(data);}
export async function changeFinanceAccountState(client:SupabaseClient,input:unknown){const v=financeAccountTransitionSchema.parse(input);const {data,error}=await client.rpc('overback_change_finance_account_state',{p_request:v.request_id,p_account:v.subaccount_id,p_state:v.state,p_note:v.note});if(error||data!==v.state)throw Error('account transition failed');return v.state;}

export async function loadAccountingReadiness(client:SupabaseClient){const {data,error}=await client.rpc('overback_accounting_readiness');if(error)throw error;return accountingReadinessSchema.parse(data);}
export async function enableAccounting(client:SupabaseClient,input:unknown){const v=accountingEnableSchema.parse(input);const {data,error}=await client.rpc('overback_enable_accounting',{p_proposal:v.proposal_id});if(error||data!==true)throw Error('accounting activation failed');return true;}

 
export const posKeys={options:['pos','cash-options'] as const,receipts:(page:number)=>['pos','receipts',page] as const,receipt:(id:string)=>['pos','receipt',id] as const};
export async function requestPosQuote(client:SupabaseClient,input:unknown){
 const v=posQuoteInputSchema.parse(input);const {data,error}=await client.rpc('overback_pos_quote',{p_region:v.region_id,p_currency:v.currency,p_lines:v.lines});if(error)throw error;
 const q=posQuoteSchema.parse(data);
 if(q.region_id.toLowerCase()!==v.region_id.toLowerCase()||q.currency!==v.currency||q.lines.length!==v.lines.length||!v.lines.every(l=>q.lines.some(x=>x.variant_id.toLowerCase()===l.variant_id.toLowerCase()&&x.quantity===l.quantity)))throw Error('POS quote mismatch');
 return q;
}
export async function postPosSale(client:SupabaseClient,input:unknown){
 const v=posSaleInputSchema.parse(input);const {data,error}=await client.rpc('overback_post_pos_sale',{p_id:v.id,p_region:v.region_id,p_currency:v.currency,p_lines:v.lines,p_quote:v.quote,p_account:v.cash_account_id,p_amount:v.amount});if(error)throw error;
 const id=idSchema.parse(data);if(id.toLowerCase()!==v.id.toLowerCase())throw Error('POS sale identity mismatch');return id;
}
export async function loadPosCashOptions(client:SupabaseClient){
 const {data,error}=await client.rpc('overback_pos_cash_options');if(error)throw error;const v=posCashOptionsSchema.parse(data);
 return {enabled:v.enabled,accounts:v.accounts.slice(0,150),truncated:v.accounts.length>150};
}
export async function loadPosReceipt(client:SupabaseClient,id:string){
 const key=idSchema.parse(id);const {data,error}=await client.rpc('overback_pos_receipt',{p_id:key});if(error)throw error;if(data===null)return null;
 const receipt=posReceiptSchema.parse(data);if(receipt.id.toLowerCase()!==key.toLowerCase())throw Error('POS receipt identity mismatch');return receipt;
}
export async function loadPosReceiptHistory(client:SupabaseClient,page:number){
 const {data,error}=await client.rpc('overback_pos_receipt_queue',{p_page:posPageSchema.parse(page)});if(error)throw error;
 const rows=posReceiptRowSchema.array().max(21).parse(data);return {rows:rows.slice(0,20),more:rows.length>20};
}

export async function searchPosProducts(client:SupabaseClient,input:unknown){
 const v=posSearchInputSchema.parse(input);let q=client.from('catalog_offers').select('variant_id,product_name,variant_name,display_price,in_stock').eq('region_id',v.region_id).eq('currency_code',v.currency);
 if(v.mode==='barcode'){
  // Exact match only. The schema restricts codes to letters, digits, _ and -.
  const {data,error}=await client.from('catalog_variants').select('id')
   .eq('active',true).or('barcode.eq.'+v.search+',sku.eq.'+v.search).limit(2);
  if(error)throw error;
  if(!data?.length)return {rows:[],more:false};
  // A SKU can coincide with another variant's barcode. Never auto-add either.
  if(data.length>1)return {rows:[],more:false,ambiguous:true};
  q=q.eq('variant_id',idSchema.parse(data[0]!.id));
 }else{const literal=v.search.replace(/[\\%_]/g,c=>'\\'+c);q=q.ilike('search_text','%'+literal+'%');}
 const {data,error}=await q.order('variant_id').limit(25);if(error)throw error;const rows=posSearchRowSchema.array().max(25).parse(data);return {rows:rows.slice(0,24),more:rows.length>24};
}

export async function requestManualOrderQuote(client:SupabaseClient,input:unknown){const v=manualOrderQuoteInputSchema.parse(input);const {data,error}=await client.rpc('overback_manual_order_quote',{p_id:v.id,p_area:v.area_id,p_currency:v.currency,p_lines:v.lines});if(error)throw error;const q=quoteSchema.parse(data);if(q.address_id!==v.id||q.currency!==v.currency||q.lines.length!==v.lines.length||!v.lines.every(l=>q.lines.some(x=>x.variant_id===l.variant_id&&x.quantity===l.quantity)))throw Error('manual quote mismatch');return q;}
export async function placeManualOrder(client:SupabaseClient,input:unknown){const v=manualOrderInputSchema.parse(input);const {data,error}=await client.rpc(v.destination_id?'overback_place_manual_transfer':'overback_place_manual_order',{p_id:v.id,p_source:v.source,p_area:v.area_id,p_recipient:v.recipient,p_phone:v.phone,p_details:v.details,p_currency:v.currency,p_lines:v.lines,p_quote:v.quote,...(v.destination_id?{p_destination:v.destination_id}:{})});if(error)throw error;const id=idSchema.parse(data);if(id!==v.id)throw Error('manual order identity mismatch');return id;}

export async function loadManualDeliveryAreas(client:SupabaseClient){
 const {data,error}=await client.from('delivery_areas').select('id,name_ar,region_id').eq('active',true).order('name_ar').order('id').limit(501);if(error)throw error;
 const rows=deliveryAreaSchema.array().max(501).parse(data);return {rows:rows.slice(0,500),truncated:rows.length>500};
}
export async function findManualOrder(client:SupabaseClient,id:string){
 const key=idSchema.parse(id);const {data,error}=await client.from('customer_orders').select('id,source').eq('id',key).in('source',['phone','whatsapp']).maybeSingle();if(error)throw error;if(!data)return null;return idSchema.parse(data.id);
}

export async function manualReceiptPresent(client:SupabaseClient,id:string){const {data,error}=await client.rpc('overback_manual_receipt_present',{p_order:idSchema.parse(id)});if(error||typeof data!=='boolean')throw Error('receipt check failed');return data;}
export async function submitManualTransfer(client:SupabaseClient,id:string,reference:string){const ref=reference.trim();if(!ref||ref.length>120)throw Error('invalid reference');const {data,error}=await client.rpc('overback_submit_manual_transfer',{p_order:idSchema.parse(id),p_reference:ref});if(error)throw error;return transferStatusSchema.parse(data);}

export async function loadManualTransferDestinations(client:SupabaseClient,region:string,currency:Currency){const {data,error}=await client.rpc('overback_manual_transfer_destinations',{p_region:idSchema.parse(region),p_currency:currencySchema.parse(currency)});if(error)throw error;const rows=paymentDestinationSchema.array().max(101).parse(data);if(rows.length>100)throw Error('too many destinations');return rows;}

import {customerReturnRowSchema,customerReturnStatusSchema,returnPolicyInputSchema} from '@overback/validation';
export async function loadCustomerReturns(client:SupabaseClient,page:number,mine:boolean){if(!Number.isInteger(page)||page<0||page>10000)throw Error('invalid page');const {data,error}=await client.rpc('overback_customer_return_queue',{p_page:page,p_mine:mine});if(error)throw error;const rows=customerReturnRowSchema.array().max(21).parse(data);return {rows:rows.slice(0,20),more:rows.length>20}}
export async function requestCustomerReturn(client:SupabaseClient,id:string,order:string,reason:string){const {data,error}=await client.rpc('overback_request_customer_return',{p_id:idSchema.parse(id),p_order:idSchema.parse(order),p_reason:reason.trim()});if(error)throw error;const result=idSchema.parse(data);if(result!==id)throw Error('return identity mismatch');return result;}
export async function saveReturnPolicy(client:SupabaseClient,input:unknown){const v=returnPolicyInputSchema.parse(input);const {data,error}=await client.rpc('overback_save_return_policy',{p_kind:v.kind,p_target:v.target,p_allowed:v.allowed,p_days:v.days,p_delivery:v.refund_delivery});if(error)throw error;return idSchema.parse(data);}
export async function changeCustomerReturn(client:SupabaseClient,id:string,action:'approve'|'reject'|'restock'|'discard'|'refund',note:string,account?:string,reference?:string){const p_id=idSchema.parse(id),p_note=note.trim();let name:string,params:Record<string,unknown>={p_id,p_note};if(action==='approve'||action==='reject'){name='overback_review_customer_return';params.p_approve=action==='approve'}else if(action==='restock'||action==='discard'){name='overback_inspect_customer_return';params.p_restock=action==='restock'}else if(action==='refund'){name='overback_refund_customer_return';params.p_account=idSchema.parse(account);params.p_reference=reference?.trim()}else throw Error('invalid action');const {data,error}=await client.rpc(name,params);if(error)throw error;return customerReturnStatusSchema.parse(data);}

import {ownReturnSummarySchema} from '@overback/validation';
export async function loadMyReturnSummaries(client:SupabaseClient,orders:string[],signal?:AbortSignal){const ids=idSchema.array().max(20).parse(orders);if(!ids.length)return [];let q=client.rpc('overback_my_return_summaries',{p_orders:ids});if(signal)q=q.abortSignal(signal);const {data,error}=await q;if(error)throw error;const rows=ownReturnSummarySchema.array().max(20).parse(data);if(new Set(rows.map(x=>x.order_id)).size!==rows.length||rows.some(x=>!ids.includes(x.order_id)))throw Error('return summary identity mismatch');return rows;}
export async function requestMyReturn(client:SupabaseClient,order:string,reason:string){const why=reason.trim();if(why.length<3||why.length>500)throw Error('invalid reason');const {data,error}=await client.rpc('overback_request_my_return',{p_order:idSchema.parse(order),p_reason:why});if(error)throw error;return idSchema.parse(data);}

import {failedPrepaidRefundRowSchema} from '@overback/validation';
export async function loadFailedPrepaidRefunds(client:SupabaseClient,page:number){const {data,error}=await client.rpc('overback_failed_prepaid_queue',{p_page:posPageSchema.parse(page)});if(error)throw error;const rows=failedPrepaidRefundRowSchema.array().max(21).parse(data);return {rows:rows.slice(0,20),more:rows.length>20}}
export async function recordFailedPrepaidRefund(client:SupabaseClient,order:string,account:string,reference:string,note:string){const {data,error}=await client.rpc('overback_refund_failed_prepaid',{p_order:idSchema.parse(order),p_account:idSchema.parse(account),p_reference:reference.trim(),p_note:note.trim()});if(error)throw error;if(data!=='refunded')throw Error('unexpected refund result');return data;}

import {ownFailedRefundSchema} from '@overback/validation';
export async function loadMyFailedRefunds(client:SupabaseClient,orders:string[],signal?:AbortSignal){const ids=idSchema.array().max(20).parse(orders);if(!ids.length)return [];let q=client.rpc('overback_my_failed_refunds',{p_orders:ids});if(signal)q=q.abortSignal(signal);const {data,error}=await q;if(error)throw error;const rows=ownFailedRefundSchema.array().max(20).parse(data);if(new Set(rows.map(x=>x.order_id)).size!==rows.length||rows.some(x=>!ids.includes(x.order_id)))throw Error('refund summary identity mismatch');return rows;}

export async function cancelVerifiedPrepaid(client:SupabaseClient,order:string,note:string){const why=note.trim();if(why.length<3||why.length>500)throw Error('invalid reason');const {data,error}=await client.rpc('overback_cancel_verified_prepaid',{p_order:idSchema.parse(order),p_note:why});if(error)throw error;if(data!=='cancelled')throw Error('unexpected cancellation result');return data;}

import {posLinesSchema,partialRestockLinesSchema,partialReturnDetailSchema} from '@overback/validation';
export async function requestPartialReturn(client:SupabaseClient,id:string,order:string,reason:string,lines:unknown){const {data,error}=await client.rpc('overback_request_partial_return',{p_id:idSchema.parse(id),p_order:idSchema.parse(order),p_reason:reason.trim(),p_lines:posLinesSchema.parse(lines)});if(error)throw error;const result=idSchema.parse(data);if(result!==id)throw Error('return identity mismatch');return result;}
export async function inspectPartialReturn(client:SupabaseClient,id:string,note:string,lots:unknown){const {data,error}=await client.rpc('overback_inspect_partial_return',{p_id:idSchema.parse(id),p_lots:partialRestockLinesSchema.parse(lots),p_note:note.trim()});if(error)throw error;if(data!=='received')throw Error('unexpected inspection');return data;}
export async function loadPartialReturnDetails(client:SupabaseClient,ids:string[]){const keys=idSchema.array().max(20).parse(ids);if(!keys.length)return [];const {data,error}=await client.rpc('overback_partial_return_details',{p_ids:keys});if(error)throw error;const rows=partialReturnDetailSchema.array().max(20).parse(data);if(rows.some(r=>!keys.includes(r.id))||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('return details identity mismatch');return rows;}

import {posReturnStatusSchema} from '@overback/validation';
export async function loadPosReturnStatus(client:SupabaseClient,sale:string){const {data,error}=await client.rpc('overback_pos_return_status',{p_sale:idSchema.parse(sale)});if(error)throw error;const r=posReturnStatusSchema.nullable().parse(data);if(r&&r.sale_id!==sale)throw Error('return identity mismatch');return r;}
export async function receivePosReturn(client:SupabaseClient,sale:string,restock:boolean,note:string){const {data,error}=await client.rpc('overback_receive_pos_return',{p_sale:idSchema.parse(sale),p_restock:restock,p_note:note.trim()});if(error)throw error;return idSchema.parse(data);}
export async function payPosReturn(client:SupabaseClient,sale:string,note:string){const {data,error}=await client.rpc('overback_pay_pos_return',{p_sale:idSchema.parse(sale),p_note:note.trim()});if(error)throw error;if(data!=='refunded')throw Error('invalid refund status');return data;}

import {ownPartialOptionSchema} from '@overback/validation';
export async function loadMyPartialOptions(client:SupabaseClient,order:string,signal?:AbortSignal){let q=client.rpc('overback_my_partial_return_options',{p_order:idSchema.parse(order)});if(signal)q=q.abortSignal(signal);const {data,error}=await q;if(error)throw error;const rows=ownPartialOptionSchema.array().max(30).parse(data);if(new Set(rows.map(x=>x.variant_id)).size!==rows.length)throw Error('duplicate option');return rows;}
export async function requestMyPartialReturn(client:SupabaseClient,order:string,reason:string,lines:unknown){const why=reason.trim();if(why.length<3||why.length>500)throw Error('invalid reason');const {data,error}=await client.rpc('overback_request_my_partial_return',{p_order:idSchema.parse(order),p_reason:why,p_lines:posLinesSchema.parse(lines)});if(error)throw error;return idSchema.parse(data);}

import {posReturnLotSchema} from '@overback/validation';
export async function loadPosReturnLots(client:SupabaseClient,sale:string){const {data,error}=await client.rpc('overback_pos_return_lots',{p_sale:idSchema.parse(sale)});if(error)throw error;return posReturnLotSchema.array().max(100).parse(data);}
export async function receivePosPartialReturn(client:SupabaseClient,sale:string,lines:unknown,lots:unknown,note:string){const {data,error}=await client.rpc('overback_receive_pos_partial_return',{p_sale:idSchema.parse(sale),p_lines:posLinesSchema.parse(lines),p_lots:partialRestockLinesSchema.parse(lots),p_note:note.trim()});if(error)throw error;return idSchema.parse(data);}

import {reviewStatusSchema,reviewSubmissionSchema,publishedReviewSchema,moderationReviewSchema,reviewDecisionSchema} from '@overback/validation';
function reviewPage(page:number){if(!Number.isInteger(page)||page<0||page>1000)throw Error('invalid review page');return page;}
export async function submitProductReview(client:SupabaseClient,input:unknown){const p=reviewSubmissionSchema.parse(input);const {data,error}=await client.rpc('overback_submit_product_review',{p_order:p.order,p_product:p.product,p_rating:p.rating,p_body:p.body});if(error)throw error;return idSchema.parse(data);}
export async function loadProductReviews(client:SupabaseClient,product:string,page:number,signal?:AbortSignal){let q=client.rpc('overback_product_review_page',{p_product:idSchema.parse(product),p_page:reviewPage(page)});if(signal)q=q.abortSignal(signal);const {data,error}=await q;if(error)throw error;const rows=publishedReviewSchema.array().max(21).parse(data);return {rows:rows.slice(0,20),more:rows.length>20};}
export async function loadReviewModeration(client:SupabaseClient,status:unknown,page:number){const s=reviewStatusSchema.parse(status);const {data,error}=await client.rpc('overback_review_moderation_page',{p_status:s,p_page:reviewPage(page)});if(error)throw error;const rows=moderationReviewSchema.array().max(21).parse(data);if(rows.some(r=>r.status!==s))throw Error('review status mismatch');return {rows:rows.slice(0,20),more:rows.length>20};}
export async function moderateProductReview(client:SupabaseClient,input:unknown){const p=reviewDecisionSchema.parse(input);const {data,error}=await client.rpc('overback_moderate_product_review',{p_review:p.id,p_decision:p.decision,p_note:p.note});if(error)throw error;if(data!==p.decision)throw Error('review decision mismatch');return data;}

import {ownReviewOptionSchema,productReviewSummarySchema} from '@overback/validation';
export async function loadMyReviewOptions(client:SupabaseClient,order:string,signal?:AbortSignal){let q=client.rpc('overback_my_review_options',{p_order:idSchema.parse(order)});if(signal)q=q.abortSignal(signal);const {data,error}=await q;if(error)throw error;const rows=ownReviewOptionSchema.array().max(30).parse(data);if(new Set(rows.map(r=>r.product_id)).size!==rows.length)throw Error('duplicate review product');return rows;}
export async function loadProductReviewSummary(client:SupabaseClient,product:string,signal?:AbortSignal){let q=client.rpc('overback_product_review_summary',{p_product:idSchema.parse(product)});if(signal)q=q.abortSignal(signal);const {data,error}=await q;if(error)throw error;return productReviewSummarySchema.parse(data);}

import {bulkPriceInputSchema} from '@overback/validation';
export async function updateRegionalPrices(client:SupabaseClient,input:unknown){const p=bulkPriceInputSchema.parse(input);const {data,error}=await client.rpc('overback_update_regional_prices',{p_region:p.region,p_rows:p.rows});if(error)throw error;if(data!==p.rows.length)throw Error('price batch count mismatch');return p.rows.length;}

import {catalogImportSchema,catalogImportV2Schema} from '@overback/validation';
export async function importCatalogDrafts(client:SupabaseClient,input:unknown,custom=false){const rows=custom?catalogImportV2Schema.parse(input):catalogImportSchema.parse(input);const expected=rows.reduce((n,r)=>n+r.variants.length,0);const {data,error}=await client.rpc(custom?'overback_import_catalog_drafts_v2':'overback_import_catalog_drafts',{p_rows:rows});if(error)throw error;if(data!==expected)throw Error('catalog import count mismatch');return expected;}

import {variantAttributeRowSchema,customVariantAttributeRowSchema} from '@overback/validation';

import {catalogAttributeChoicesSchema} from '@overback/validation';
export async function loadCatalogAttributeChoices(client:SupabaseClient,o:Pick<Options,'regionId'|'currency'|'category'|'search'|'inStock'|'min'|'max'|'enhancedSearch'>,signal:AbortSignal){
 const {data,error}=await client.rpc(o.enhancedSearch&&o.search?'overback_catalog_attribute_choices_v2':'overback_catalog_attribute_choices',{p_region:idSchema.parse(o.regionId),p_currency:currencySchema.parse(o.currency),p_category:o.category?idSchema.parse(o.category):null,p_search:o.search,p_in_stock:o.inStock??false,p_min:o.min??null,p_max:o.max??null}).abortSignal(signal);
 if(error)throw error;return catalogAttributeChoicesSchema.parse(data);
}

import {accountDeletionStateSchema,accountDeletionQueueRowSchema} from '@overback/validation';
export async function ownAccountDeletion(client:SupabaseClient,actor:string,action:'state'|'request'|'cancel',request?:string,signal?:AbortSignal){
 let q=client.rpc('overback_account_deletion',{p_action:action,p_expected_actor:idSchema.parse(actor),p_request:request?idSchema.parse(request):null});if(signal)q=q.abortSignal(signal);
 const {data,error}=await q;
 if(error)throw error;return accountDeletionStateSchema.parse(data);
}
export async function accountDeletionQueue(client:SupabaseClient,actor:string,page:number){
 if(!Number.isInteger(page)||page<0||page>1000)throw Error('invalid page');
 const {data,error}=await client.rpc('overback_account_deletion',{p_action:'list',p_expected_actor:idSchema.parse(actor),p_page:page});
 if(error)throw error;const rows=accountDeletionQueueRowSchema.array().max(21).parse(data);return {rows:rows.slice(0,20),more:rows.length>20};
}

import {inventoryMonitorModeSchema,inventoryMonitorStockSchema,inventoryMonitorLotSchema} from '@overback/validation';
export async function loadInventoryMonitor(client:SupabaseClient,mode:'low'|'expiry'|'expired'|'settings',page:number,days:number){
 if(!Number.isInteger(page)||page<0||page>10000||![7,30,60,90].includes(days))throw Error('invalid inventory monitor page');
 const {data,error}=await client.rpc('overback_inventory_monitor',{p_action:inventoryMonitorModeSchema.parse(mode),p_page:page,p_days:days});if(error)throw error;
 const stock=mode==='low'||mode==='settings';
 if(stock){const rows=inventoryMonitorStockSchema.array().max(31).parse(data);return {stock:rows.slice(0,30),lots:[],more:rows.length>30};}
 const rows=inventoryMonitorLotSchema.array().max(31).parse(data);return {stock:[],lots:rows.slice(0,30),more:rows.length>30};
}

import {inventoryReceiptDetailSchema} from '@overback/validation';
export async function loadInventoryReceiptDetail(client:SupabaseClient,id:string,page:number){
 if(!Number.isInteger(page)||page<0||page>10000)throw Error('invalid receipt page');
 const {data,error}=await client.rpc('overback_inventory_receipt_detail',{p_receipt:idSchema.parse(id),p_page:page});if(error)throw error;
 if(data===null)return null;
 const receipt=inventoryReceiptDetailSchema.parse(data);return {...receipt,lots:receipt.lots.slice(0,30),more:receipt.lots.length>30};
}

import {inventoryReconciliationRowSchema} from '@overback/validation';
export async function loadInventoryReconciliation(client:SupabaseClient,page:number,onlyDifferences:boolean){
 if(!Number.isInteger(page)||page<0||page>10000)throw Error('invalid reconciliation page');
 const {data,error}=await client.rpc('overback_inventory_reconciliation',{p_page:page,p_only_differences:onlyDifferences});if(error)throw error;
 const rows=inventoryReconciliationRowSchema.array().max(31).parse(data);
 if(new Set(rows.map(r=>r.variant_id)).size!==rows.length||onlyDifferences&&rows.some(r=>r.lot_difference==='0'&&r.movement_difference==='0'))throw Error('invalid reconciliation result');
 return {rows:rows.slice(0,30),more:rows.length>30};
}

import {purchasePlanInputSchema,purchasePlanRowSchema} from '@overback/validation';
export async function createPurchasePlan(client:SupabaseClient,input:unknown){
 const p=purchasePlanInputSchema.parse(input);const {data,error}=await client.rpc('overback_purchase_plan_create',{p_id:p.id,p_supplier:p.supplier,p_note:p.note,p_lines:p.lines});if(error)throw error;
 if(idSchema.parse(data)!==p.id)throw Error('purchase plan identity mismatch');return p.id;
}
export async function loadPurchasePlans(client:SupabaseClient,page:number){
 if(!Number.isInteger(page)||page<0||page>10000)throw Error('invalid purchase page');
 const {data,error}=await client.rpc('overback_purchase_plan_page',{p_page:page});if(error)throw error;const rows=purchasePlanRowSchema.array().max(21).parse(data);return {rows:rows.slice(0,20),more:rows.length>20};
}

import {purchasePlanReceiveSchema} from '@overback/validation';
export async function receivePurchasePlan(client:SupabaseClient,input:unknown){
 const p=purchasePlanReceiveSchema.parse(input);const {data,error}=await client.rpc('overback_receive_purchase_plan',{p_plan:p.plan,p_request:p.request,p_reference:p.reference,p_lines:p.lines});if(error)throw error;return idSchema.parse(data);
}

import {supplierReturnInputSchema,supplierReturnPageSchema} from '@overback/validation';
export async function loadSupplierReturns(client:SupabaseClient,receipt:string,page:number){
 const {data,error}=await client.rpc('overback_supplier_return_page',{p_receipt:idSchema.parse(receipt),p_page:page});if(error)throw error;
 const parsed=supplierReturnPageSchema.parse(data);return {enabled:parsed.enabled,rows:parsed.rows.slice(0,20),more:parsed.rows.length>20};
}
export async function postSupplierReturn(client:SupabaseClient,input:unknown){
 const p=supplierReturnInputSchema.parse(input);const {data,error}=await client.rpc('overback_post_supplier_return',{p_id:p.id,p_receipt:p.receipt,p_lot:p.lot,p_qty:Number(p.quantity),p_expected:p.expected,p_reference:p.reference,p_reason:p.reason});if(error)throw error;return idSchema.parse(data);
}

import {supplierSettlementInputSchema,supplierFinanceOptionSchema,supplierStatementSchema} from '@overback/validation';
export async function loadSupplierFinanceOptions(client:SupabaseClient,kind:'supplier'|'funding',search:string,page:number){
 const {data,error}=await client.rpc('overback_supplier_finance_options',{p_kind:kind,p_search:search,p_page:page});if(error)throw error;
 const rows=supplierFinanceOptionSchema.array().max(51).parse(data);return {rows:rows.slice(0,50),more:rows.length>50};
}
export async function loadSupplierStatement(client:SupabaseClient,account:string,page:number){
 const {data,error}=await client.rpc('overback_supplier_statement',{p_account:idSchema.parse(account),p_page:page});if(error)throw error;
 const parsed=supplierStatementSchema.parse(data);return {...parsed,rows:parsed.rows.slice(0,50),more:parsed.rows.length>50};
}
export async function postSupplierSettlement(client:SupabaseClient,input:unknown){
 const p=supplierSettlementInputSchema.parse(input);const {data,error}=await client.rpc('overback_post_supplier_settlement',{p_id:p.id,p_supplier:p.supplier,p_funding:p.funding,p_amount:p.amount,p_reference:p.reference,p_note:p.note});if(error)throw error;return idSchema.parse(data);
}

import {purchasePlanHistorySchema} from '@overback/validation';
export async function loadPurchasePlanHistory(client:SupabaseClient,plan:string,receiptPage:number,revisionPage:number){
 const {data,error}=await client.rpc('overback_purchase_plan_history',{p_plan:idSchema.parse(plan),p_receipt_page:receiptPage,p_revision_page:revisionPage});if(error)throw error;
 if(data===null)return null;
 const p=purchasePlanHistorySchema.parse(data);return {...p,receipts:p.receipts.slice(0,20),moreReceipts:p.receipts.length>20,revisions:p.revisions.slice(0,20),moreRevisions:p.revisions.length>20};
}

import {checkoutCouponPreviewSchema,couponPreviewCodeSchema} from '@overback/validation';
export async function requestCheckoutCouponPreview(client:SupabaseClient,addressId:string,regionId:string,currency:Currency,lines:CartLine[],code:string){
 const {data,error}=await client.rpc('overback_checkout_coupon_preview',{p_address:idSchema.parse(addressId),p_currency:currencySchema.parse(currency),p_lines:checkoutLinesSchema.parse(lines).map(l=>({variant_id:l.variantId,quantity:l.quantity})),p_code:couponPreviewCodeSchema.parse(code)});
 if(error)throw error;
 const result=checkoutCouponPreviewSchema.parse(data);
 if(result.base_quote.address_id!==addressId||result.base_quote.region_id!==regionId||result.base_quote.currency!==currency)throw Error('quote identity mismatch');
 return result;
}

import {supportStateSchema,supportTicketSchema,supportThreadSchema,supportOpenSchema,supportReplySchema} from '@overback/validation';
export async function loadSupportTickets(client:SupabaseClient,staff:boolean,state:'open'|'closed'|null,page:number,signal?:AbortSignal){
 let q=client.rpc('overback_support_ticket_page',{p_staff:staff,p_state:state===null?null:supportStateSchema.parse(state),p_page:page});if(signal)q=q.abortSignal(signal);const {data,error}=await q;if(error)throw error;
 const rows=supportTicketSchema.array().max(21).parse(data);return {rows:rows.slice(0,20),more:rows.length>20};
}
export async function loadSupportThread(client:SupabaseClient,ticket:string,staff:boolean,signal?:AbortSignal){
 let q=client.rpc('overback_support_ticket_thread',{p_ticket:idSchema.parse(ticket),p_staff:staff});if(signal)q=q.abortSignal(signal);const {data,error}=await q;if(error)throw error;return supportThreadSchema.parse(data);
}
export async function openSupportTicket(client:SupabaseClient,input:unknown){
 const p=supportOpenSchema.parse(input);const {data,error}=await client.rpc('overback_open_support_ticket',{p_id:p.id,p_subject:p.subject,p_body:p.body,p_order:p.orderId});if(error)throw error;return idSchema.parse(data);
}
export async function replySupportTicket(client:SupabaseClient,input:unknown,staff:boolean){
 const p=supportReplySchema.parse(input);const {data,error}=await client.rpc('overback_reply_support_ticket',{p_ticket:p.ticket,p_id:p.id,p_body:p.body,p_staff:staff});if(error)throw error;return idSchema.parse(data);
}
export async function closeSupportTicket(client:SupabaseClient,ticket:string,staff:boolean){
 const {data,error}=await client.rpc('overback_close_support_ticket',{p_ticket:idSchema.parse(ticket),p_staff:staff});if(error)throw error;return supportStateSchema.parse(data);
}

import {draftFinanceSetupSchema} from '@overback/validation';
export async function prepareMissingFinanceAccounts(client:SupabaseClient){
 const {data,error}=await client.rpc('overback_prepare_missing_finance_accounts');if(error)throw error;return draftFinanceSetupSchema.parse(data);
}

export async function loadOrderTransferStates(client:SupabaseClient,ids:string[]){
 if(!ids.length)return [];
 const {data,error}=await client.from('order_transfers').select('order_id,status').in('order_id',idSchema.array().max(20).parse(ids));if(error)throw error;
 return (data??[]).map(r=>({order_id:idSchema.parse(r.order_id),status:transferStatusSchema.parse(r.status)}));
}

import {notificationKeySchema,notificationInboxRowSchema,reportDateSchema,orderOperationsReportSchema} from '@overback/validation';
export type NotificationFilter='all'|'order'|'support'|'payment'|'unread';
export async function loadNotificationInbox(client:SupabaseClient,page:number,signal?:AbortSignal,withPayments=false,filter?:NotificationFilter):Promise<{rows:ReturnType<typeof notificationInboxRowSchema.parse>[];more:boolean;unreadCount?:number}>{
 if(filter!==undefined){let query=client.rpc('overback_notification_inbox_filtered',{p_page:page,p_filter:filter,p_payments:withPayments});if(signal)query=query.abortSignal(signal);const {data,error}=await query;if(error||!data||!Number.isSafeInteger(data.unread_count)||data.unread_count<0)throw Error('notification inbox unavailable');const rows=notificationInboxRowSchema.array().max(21).parse(data.rows);return {rows:rows.slice(0,20),more:rows.length>20,unreadCount:data.unread_count};}
 let query=client.rpc(withPayments?'overback_notification_inbox_v2':'overback_notification_inbox',{p_page:page});if(signal)query=query.abortSignal(signal);
 const {data,error}=await query;if(error)throw error;const rows=notificationInboxRowSchema.array().max(21).parse(data);return {rows:rows.slice(0,20),more:rows.length>20};
}
export async function markNotificationRead(client:SupabaseClient,key:string){
 const {data,error}=await client.rpc('overback_read_notification',{p_key:notificationKeySchema.parse(key)});if(error||data!==true)throw Error('notification acknowledgement failed');return true;
}
export async function loadOrderOperationsReport(client:SupabaseClient,from:string,to:string){
 const {data,error}=await client.rpc('overback_order_operations_report',{p_from:reportDateSchema.parse(from),p_to:reportDateSchema.parse(to)});if(error)throw error;const result=orderOperationsReportSchema.parse(data);if(result.from!==from||result.to!==to)throw Error('report range mismatch');return result;
}

import {periodFinanceReportSchema} from '@overback/validation';
export async function loadPeriodFinanceReport(client:SupabaseClient,from:string,to:string){
 const {data,error}=await client.rpc('overback_period_finance_report',{p_from:reportDateSchema.parse(from),p_to:reportDateSchema.parse(to)});if(error)throw error;
 const result=periodFinanceReportSchema.parse(data);if(result.from!==from||result.to!==to)throw Error('finance period mismatch');return result;
}

import {shoppingStateSchema,shoppingWriteSchema,shoppingWriteResultSchema} from '@overback/validation';
export const shoppingKeys={own:(userId:string)=>['shopping-state',userId] as const};
export async function loadShoppingState(client:SupabaseClient,userId:string,signal:AbortSignal){
 const {data,error}=await client.rpc('overback_shopping_state',{p_user:idSchema.parse(userId)}).abortSignal(signal);
 if(error)throw error;return shoppingStateSchema.parse(data);
}
export async function saveShoppingState(client:SupabaseClient,userId:string,input:unknown){
 const p=shoppingWriteSchema.parse(input);
 const {data,error}=await client.rpc('overback_save_shopping_state',{p_user:idSchema.parse(userId),p_expected:p.expected,p_operation:p.operation,p_cart:p.cart,p_favorites:p.favorites});
 if(error)throw error;return shoppingWriteResultSchema.parse(data);
}

export async function hideOwnNotification(client:SupabaseClient,userId:string,key:string){const {data,error}=await client.rpc('overback_hide_notification',{p_user:idSchema.parse(userId),p_key:notificationKeySchema.parse(key)});if(error||data!==true)throw Error('notification hide failed');return true;}
export async function readAllOwnNotifications(client:SupabaseClient,userId:string){const {data,error}=await client.rpc('overback_read_all_notifications',{p_user:idSchema.parse(userId)});if(error||data!==true)throw Error('notification bulk read failed');return true;}

export const addressPreferenceKeys={own:(userId:string,regionId:string)=>['address-default',userId,regionId] as const};
export async function loadDefaultAddress(client:SupabaseClient,userId:string,regionId:string,signal:AbortSignal){const {data,error}=await client.rpc('overback_customer_default_address',{p_user:idSchema.parse(userId),p_region:idSchema.parse(regionId)}).abortSignal(signal);if(error)throw error;return data===null?null:idSchema.parse(data);}
export async function setDefaultAddress(client:SupabaseClient,userId:string,regionId:string,id:string){const {data,error}=await client.rpc('overback_set_customer_default_address',{p_user:idSchema.parse(userId),p_region:idSchema.parse(regionId),p_address:idSchema.parse(id)});if(error||data!==id)throw Error('default address not confirmed');return id;}

import {ownReviewOptionV2Schema,moderationReviewV2Schema,reviewDecisionV2Schema,ownReviewChangeSchema} from '@overback/validation';
export async function loadMyReviewOptionsV2(client:SupabaseClient,userId:string,order:string,signal?:AbortSignal){let q=client.rpc('overback_my_review_options_v2',{p_user:idSchema.parse(userId),p_order:idSchema.parse(order)});if(signal)q=q.abortSignal(signal);const {data,error}=await q;if(error)throw error;const rows=ownReviewOptionV2Schema.array().max(30).parse(data);if(new Set(rows.map(r=>r.product_id)).size!==rows.length)throw Error('duplicate review product');return rows;}
export async function changeOwnReview(client:SupabaseClient,input:unknown){const p=ownReviewChangeSchema.parse(input);const {data,error}=await client.rpc('overback_change_own_review',{p_user:p.userId,p_review:p.reviewId,p_expected:p.expected,p_operation:p.operation,p_action:p.action,p_rating:p.action==='edit'?p.rating:null,p_body:p.action==='edit'?p.body:null});if(error||data!==p.operation)throw Error('review change not confirmed');return p.operation;}
export async function loadReviewModerationV2(client:SupabaseClient,status:unknown,page:number){const s=reviewStatusSchema.parse(status);const {data,error}=await client.rpc('overback_review_moderation_page_v2',{p_status:s,p_page:reviewPage(page)});if(error)throw error;const rows=moderationReviewV2Schema.array().max(21).parse(data);if(rows.some(r=>r.status!==s))throw Error('review status mismatch');return {rows:rows.slice(0,20),more:rows.length>20};}
export async function moderateProductReviewV2(client:SupabaseClient,input:unknown){const p=reviewDecisionV2Schema.parse(input);const {data,error}=await client.rpc('overback_moderate_product_review_v2',{p_review:p.id,p_revision:p.revision,p_decision:p.decision,p_note:p.note});if(error||data!==p.decision)throw Error('review changed or decision failed');return p.decision;}
export async function loadArchivedSupport(client:SupabaseClient,userId:string,page:number,signal?:AbortSignal){let q=client.rpc('overback_own_archived_support_page',{p_user:idSchema.parse(userId),p_page:page});if(signal)q=q.abortSignal(signal);const {data,error}=await q;if(error)throw error;const rows=supportTicketSchema.array().max(21).parse(data);return {rows:rows.slice(0,20),more:rows.length>20};}
export async function archiveOwnSupport(client:SupabaseClient,userId:string,ticket:string,archive:boolean){const {data,error}=await client.rpc('overback_archive_own_support_ticket',{p_user:idSchema.parse(userId),p_ticket:idSchema.parse(ticket),p_archive:archive});if(error||data!==archive)throw Error('archive not confirmed');return archive;}

import {isOrderReceiptPath,receiptDraftSchema} from '@overback/validation';
export async function loadReceiptDraft(client:SupabaseClient,userId:string,orderId:string,signal?:AbortSignal){
 const order=idSchema.parse(orderId);let q=client.rpc('overback_receipt_draft',{p_user:idSchema.parse(userId),p_order:order});if(signal)q=q.abortSignal(signal);const {data,error}=await q;if(error)throw error;const draft=receiptDraftSchema.parse(data);if(draft.path!==null&&!isOrderReceiptPath(order,draft.path))throw Error('receipt identity mismatch');return draft;
}
export async function reserveReceiptReplacement(client:SupabaseClient,userId:string,orderId:string,expected:string,operation:string){
 const order=idSchema.parse(orderId);if(!isOrderReceiptPath(order,expected))throw Error('invalid receipt');
 const {data,error}=await client.rpc('overback_reserve_receipt_replacement',{p_user:idSchema.parse(userId),p_order:order,p_expected:expected,p_operation:idSchema.parse(operation)});if(error)throw error;if(!isOrderReceiptPath(order,data)||data===order+'/receipt'||data===expected)throw Error('replacement identity mismatch');return data;
}
export async function submitTransferReceipt(client:SupabaseClient,userId:string,orderId:string,reference:string,path:string){
 const order=idSchema.parse(orderId),ref=reference.trim();if(!ref||ref.length>120||!isOrderReceiptPath(order,path))throw Error('invalid receipt submission');
 const {data,error}=await client.rpc('overback_submit_transfer_receipt',{p_user:idSchema.parse(userId),p_order:order,p_reference:ref,p_path:path});if(error||data!=='submitted')throw Error('receipt submission not confirmed');return data;
}

import {liveCouponQuoteSchema} from '@overback/validation';
export async function requestLiveCouponQuote(client:SupabaseClient,userId:string,addressId:string,regionId:string,currency:Currency,lines:CartLine[],code:string){
 const {data,error}=await client.rpc('overback_live_coupon_quote',{p_user:idSchema.parse(userId),p_address:idSchema.parse(addressId),p_currency:currencySchema.parse(currency),p_lines:checkoutLinesSchema.parse(lines).map(l=>({variant_id:l.variantId,quantity:l.quantity})),p_code:couponPreviewCodeSchema.parse(code)});
 if(error)throw error;const q=liveCouponQuoteSchema.parse(data);if(q.base_quote.address_id!==addressId||q.base_quote.region_id!==regionId||q.base_quote.currency!==currency)throw Error('quote identity mismatch');return q;
}
export async function requestAutomaticCouponQuote(client:SupabaseClient,userId:string,addressId:string,regionId:string,currency:Currency,lines:CartLine[]){
 const {data,error}=await client.rpc('overback_automatic_coupon_quote',{p_user:idSchema.parse(userId),p_address:idSchema.parse(addressId),p_currency:currencySchema.parse(currency),p_lines:checkoutLinesSchema.parse(lines).map(l=>({variant_id:l.variantId,quantity:l.quantity}))});
 if(error)throw error;if(data===null)return null;
 const code=couponPreviewCodeSchema.parse(data.code),q=liveCouponQuoteSchema.parse(data.quote);
 if(q.base_quote.address_id!==addressId||q.base_quote.region_id!==regionId||q.base_quote.currency!==currency)throw Error('automatic quote identity mismatch');
 return {code,quote:q};
}
export async function reserveLiveCoupon(client:SupabaseClient,userId:string,requestId:string,addressId:string,currency:Currency,lines:CartLine[],code:string,expected:unknown){
 const q=liveCouponQuoteSchema.parse(expected);if(q.base_quote.address_id!==addressId||q.base_quote.currency!==currency)throw Error('quote identity mismatch');
 const {data,error}=await client.rpc('overback_reserve_live_coupon',{p_user:idSchema.parse(userId),p_request:idSchema.parse(requestId),p_address:idSchema.parse(addressId),p_currency:currencySchema.parse(currency),p_lines:checkoutLinesSchema.parse(lines).map(l=>({variant_id:l.variantId,quantity:l.quantity})),p_base:q.base_quote,p_code:couponPreviewCodeSchema.parse(code),p_preview:q.preview});
 if(error)throw error;const h=checkoutHoldSchema.parse(data);if(h.coupon?.code!==code||h.quote.total_display!==q.net_quote.total_display||h.quote.total_yer!==q.net_quote.total_yer)throw Error('net reservation mismatch');return h;
}
export async function placeLiveCouponOrder(client:SupabaseClient,userId:string,holdId:string,destination:string|null,expected:unknown){
 const {data,error}=await client.rpc('overback_place_live_coupon_order',{p_user:idSchema.parse(userId),p_hold:idSchema.parse(holdId),p_destination:destination===null?null:idSchema.parse(destination),p_expected_net:quoteSchema.parse(expected)});
 if(error)throw error;return idSchema.parse(data);
}

import {customerReferralSchema,referralCodeSchema,referralSummarySchema} from '@overback/validation';
export async function ownReferral(client:SupabaseClient,userId:string,action:'state'|'create'|'claim',code?:string,signal?:AbortSignal,shortCodes=false){
 let q=client.rpc(shortCodes?'overback_customer_referral_v2':'overback_customer_referral',{p_actor:idSchema.parse(userId),p_action:action,p_code:action==='claim'?referralCodeSchema.parse(code):null});
 if(signal)q=q.abortSignal(signal);
 const {data,error}=await q;if(error)throw error;return customerReferralSchema.parse(data);
}
export async function loadReferralSummary(client:SupabaseClient){
 const {data,error}=await client.rpc('overback_referral_summary');if(error)throw error;return referralSummarySchema.parse(data);
}

import {exchangeRowSchema,exchangeTextSchema} from '@overback/validation';
export async function loadExchanges(client:SupabaseClient,userId:string,orderId:string|null,page=0,staff=false,signal?:AbortSignal){
 if(!Number.isInteger(page)||page<0||page>10000)throw Error('invalid exchange page');
 let request=client.rpc('overback_exchange_rows',{p_actor:idSchema.parse(userId),p_order:orderId===null?null:idSchema.parse(orderId),p_page:page,p_staff:staff});
 if(signal)request=request.abortSignal(signal);
 const {data,error}=await request;if(error)throw error;const rows=exchangeRowSchema.array().max(21).parse(data);
 if(orderId!==null&&rows.some(r=>r.order_id!==orderId))throw Error('exchange order mismatch');
 return {rows:rows.slice(0,20),more:rows.length>20};
}
export async function requestExchange(client:SupabaseClient,userId:string,orderId:string,reason:string,desired:string){
 const {data,error}=await client.rpc('overback_request_exchange',{p_actor:idSchema.parse(userId),p_order:idSchema.parse(orderId),p_reason:exchangeTextSchema.parse(reason),p_desired:exchangeTextSchema.parse(desired)});
 if(error)throw error;return idSchema.parse(data);
}
export async function linkExchange(client:SupabaseClient,returnId:string,replacement:string){
 const {data,error}=await client.rpc('overback_link_exchange',{p_return:idSchema.parse(returnId),p_replacement:idSchema.parse(replacement)});
 if(error)throw error;if(data!==true)throw Error('exchange linkage not confirmed');
}

import {storePageSlugSchema,storePageTitleSchema,storePageBodySchema,publishedStorePageSchema,draftStorePageSchema} from '@overback/validation';
export async function loadPublishedStorePages(client:SupabaseClient,signal:AbortSignal){
 const {data,error}=await client.from('store_information_pages').select('slug,revision_id,title,body,published_at').order('slug').limit(5).abortSignal(signal);
 if(error)throw error;return publishedStorePageSchema.array().max(5).parse(data);
}
export async function manageStorePages(client:SupabaseClient,actor:string,input:{action:'list'|'save'|'publish'|'unpublish';slug?:string;draft?:string|null;published?:string|null;title?:string;body?:string}){
 const {data,error}=await client.rpc('overback_manage_store_information',{p_actor:idSchema.parse(actor),p_action:input.action,p_slug:input.slug?storePageSlugSchema.parse(input.slug):null,p_draft:input.draft?idSchema.parse(input.draft):null,p_public:input.published?idSchema.parse(input.published):null,p_title:input.action==='save'?storePageTitleSchema.parse(input.title):null,p_body:input.action==='save'?storePageBodySchema.parse(input.body):null});
 if(error)throw error;return draftStorePageSchema.array().max(5).parse(data);
}

import {homeProductSectionInputSchema,homeProductSectionSchema} from '@overback/validation';
export type HomeProductSection=ReturnType<typeof homeProductSectionSchema.parse>;
export async function loadHomeProductSections(client:SupabaseClient,regionId:string,signal:AbortSignal){
 const {data,error}=await client.from('home_product_sections').select('*').or('region_id.is.null,region_id.eq.'+idSchema.parse(regionId)).order('slot').limit(8).abortSignal(signal);
 if(error)throw error;return homeProductSectionSchema.array().max(8).parse(data).filter(x=>x.active&&(!x.region_id||x.region_id===regionId));
}
export async function manageHomeProductSections(client:SupabaseClient,actor:string,action:'list'|'save'|'remove',slot:number|null=null,revision:string|null=null,input?:unknown){
 if(action!=='list'&&(!Number.isInteger(slot)||slot!<1||slot!>8))throw Error('invalid section slot');
 const {data,error}=await client.rpc('overback_manage_home_product_sections',{p_actor:idSchema.parse(actor),p_action:action,p_slot:slot,p_expected:revision?idSchema.parse(revision):null,p_data:action==='save'?homeProductSectionInputSchema.parse(input):null});
 if(error)throw error;return homeProductSectionSchema.array().max(8).parse(data);
}

import {accountSessionSchema} from '@overback/validation';
export async function loadOwnAccountSessions(client:SupabaseClient,userId:string,page=0,signal?:AbortSignal){
 if(!Number.isInteger(page)||page<0||page>1000)throw Error('invalid session page');
 let request=client.rpc('overback_own_account_sessions',{p_actor:idSchema.parse(userId),p_page:page});if(signal)request=request.abortSignal(signal);
 const {data,error}=await request;if(error)throw error;const rows=accountSessionSchema.array().max(21).parse(data);
 if(new Set(rows.map(x=>x.id)).size!==rows.length||(page===0&&rows[0]?.current!==true)||(page>0&&rows.some(x=>x.current)))throw Error('invalid session inventory');
 return {rows:rows.slice(0,20),more:rows.length>20};
}
export const accountSessionPlatform={android:'Android',ios:'iOS',windows:'Windows',mac:'macOS',linux:'Linux',unknown:'جهاز غير محدد'} as const;

import {accountErasurePreflightSchema} from '@overback/validation';
export async function loadAccountErasurePreflight(client:SupabaseClient,actor:string,requestId:string){
 const {data,error}=await client.rpc('overback_account_erasure_preflight',{p_actor:idSchema.parse(actor),p_request:idSchema.parse(requestId)});if(error)throw error;
 const r=accountErasurePreflightSchema.parse(data);if(r.request_id!==requestId)throw Error('privacy review identity mismatch');return r;
}

import {publicProductInformationSchema} from '@overback/validation';
export async function loadPublicProductInformation(client:SupabaseClient,product:string,signal:AbortSignal){const {data,error}=await client.rpc('overback_product_public_information',{p_product:idSchema.parse(product)}).abortSignal(signal);if(error)throw error;return publicProductInformationSchema.nullable().parse(data);}

import {variantPresentationSchema} from '@overback/validation';
export async function loadVariantPresentation(client:SupabaseClient,product:string,region:string,currency:Currency,signal:AbortSignal){const {data,error}=await client.rpc('overback_product_variant_presentation',{p_product:idSchema.parse(product),p_region:idSchema.parse(region),p_currency:currencySchema.parse(currency)}).abortSignal(signal);if(error)throw error;const rows=variantPresentationSchema.array().max(200).parse(data);if(new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('duplicate variant');return rows;}

export async function loadSupportImageIds(client:SupabaseClient,ticket:string,signal?:AbortSignal){
 let q=client.rpc('overback_support_image_ids',{p_ticket:idSchema.parse(ticket)});if(signal)q=q.abortSignal(signal);
 const {data,error}=await q;if(error)throw error;return idSchema.array().max(100).parse(data);
}
export function supportImagePath(ticket:string,message:string){return idSchema.parse(ticket)+'/'+idSchema.parse(message)+'/image'}

import {storePublicPreferencesSchema} from '@overback/validation';
export async function loadStorePublicPreferences(client:SupabaseClient,signal?:AbortSignal){let query=client.from('store_public_preferences').select('revision,page_order,contact_email,contact_phone').eq('singleton',true);if(signal)query=query.abortSignal(signal);const {data,error}=await query.single();if(error)throw error;return storePublicPreferencesSchema.parse(data);}
export async function saveStorePublicPreferences(client:SupabaseClient,actor:string,input:unknown){const v=storePublicPreferencesSchema.parse(input);const {data,error}=await client.rpc('overback_save_store_public_preferences',{p_actor:idSchema.parse(actor),p_revision:v.revision,p_order:v.page_order,p_email:v.contact_email,p_phone:v.contact_phone});if(error)throw error;return idSchema.parse(data);}

import {supportConversationSummarySchema} from '@overback/validation';
export async function loadSupportConversationSummaries(client:SupabaseClient,ids:string[],signal?:AbortSignal){
 const list=idSchema.array().max(20).parse(ids);if(!list.length)return [];
 let q=client.rpc('overback_own_support_conversation_summaries',{p_ids:list});if(signal)q=q.abortSignal(signal);
 const {data,error}=await q;if(error)throw error;const rows=supportConversationSummarySchema.array().max(20).parse(data);if(rows.length!==new Set(list).size||new Set(rows.map(r=>r.ticket_id)).size!==rows.length||rows.some(r=>!list.includes(r.ticket_id)))throw Error('support summary mismatch');return rows;
}
export async function acknowledgeSupportReplies(client:SupabaseClient,ticket:string,messages:string[]){
 const {data,error}=await client.rpc('overback_acknowledge_support_replies',{p_ticket:idSchema.parse(ticket),p_messages:idSchema.array().max(100).parse(messages)});if(error||data!==true)throw Error('acknowledgement unavailable');
}
