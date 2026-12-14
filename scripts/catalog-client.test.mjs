import test from 'node:test';import assert from 'node:assert/strict';
import {formatCatalogPrice,normalizeCatalogSearch,stockLabel} from '../apps/mobile/src/lib/catalog.ts';
test('exact decimal text formatting does not perform floating point calculations',()=>{assert.equal(formatCatalogPrice('12500','YER'),'12,500 ر.ي');assert.equal(formatCatalogPrice('100000000000000000.01','USD'),'100,000,000,000,000,000.01 دولار');assert.equal(formatCatalogPrice('12.30','SAR'),'12.30 ر.س');assert.equal(formatCatalogPrice('1e5','YER'),'—');});
test('search normalizes wildcard input and bounds query size',()=>{assert.equal(normalizeCatalogSearch('  هاتف  %_  جديد  '),'هاتف جديد');assert.equal(normalizeCatalogSearch('x'.repeat(150)).length,100);});

test('stock indicator uses the database boolean and never assumes availability',()=>{assert.equal(stockLabel(true),'متوفر في المخزون');assert.equal(stockLabel(false),'نفد المخزون');assert.equal(stockLabel(undefined),'التوفر غير مؤكد');assert.equal(stockLabel('true'),'التوفر غير مؤكد');});

import {cleanCart,changeQuantity,cartTotals} from '../apps/mobile/src/lib/cart.ts';
const id='34050000-0000-4000-8000-000000000030';
test('cart persists only valid distinct IDs and bounded quantities',()=>{assert.deepEqual(cleanCart([{variantId:id,quantity:2,price:1},{variantId:id,quantity:3},{variantId:'bad',quantity:1}]),[{variantId:id,quantity:2}]);assert.deepEqual(changeQuantity([],id,100),[]);assert.deepEqual(changeQuantity(changeQuantity([],id,2),id,0),[]);});
test('cart total uses fresh decimal amounts and refuses unavailable or missing products',()=>{const line={variantId:id,quantity:3},offer={variant_id:id,currency_code:'SAR',price_yer:'12500',display_price:'100.01',in_stock:true};const t=cartTotals([line],[offer],'SAR');assert.equal(t.display,'300.03');assert.equal(t.baseYER,'37500');assert.equal(t.complete,true);assert.equal(cartTotals([line],[{...offer,in_stock:false}],'SAR').complete,false);assert.equal(cartTotals([line],[],'SAR').complete,false);assert.equal(cartTotals([line],[offer],'USD').complete,false);});

import {addressInputSchema,quoteSchema,checkoutLinesSchema} from '../packages/validation/index.ts';
test('shared Zod validates address phone, exact quotes and unique checkout lines',()=>{const a={area_id:id,recipient:' QA ',phone:'+967777000000',details:'QA address'};assert.equal(addressInputSchema.parse(a).recipient,'QA');assert.equal(addressInputSchema.safeParse({...a,phone:'wrong'}).success,false);assert.equal(checkoutLinesSchema.safeParse([{variantId:id,quantity:1},{variantId:id,quantity:2}]).success,false);assert.equal(quoteSchema.safeParse({region_id:id,address_id:id,currency:'YER',products_display:'100',delivery_display:'0',total_display:100,reserved:false}).success,false);});

import {checkoutHoldSchema} from '../packages/validation/index.ts';
test('full server quote is retained for reservation compare-and-set',()=>{const q={region_id:id,address_id:id,currency:'YER',rate_id:null,yer_per_unit:'1',lines:[{variant_id:id,quantity:2,unit_yer:'12500',unit_display:'12500'}],products_yer:'25000',delivery_yer:'500',total_yer:'25500',products_display:'25000',delivery_display:'500',total_display:'25500',reserved:false};assert.deepEqual(quoteSchema.parse(q),q);assert.equal(quoteSchema.safeParse({...q,total_yer:25500}).success,false);assert.equal(checkoutHoldSchema.safeParse({hold_id:id,expires_at:'invalid',quote:q,active:true}).success,false);});

import {customerReturnRowSchema,ownReturnSummarySchema,ownFailedRefundSchema} from '../packages/validation/index.ts';
test('return payloads accept ordinary PostgreSQL decimal strings and reject internal fields',()=>{
 const row={id,order_id:id,reason:'QA',currency_code:'SAR',refund_amount:'100.00',created_at:'2026-12-07T00:00:00Z',status:'received',restock:true,refund_account_id:id};
 assert.equal(customerReturnRowSchema.safeParse(row).success,true);
 assert.equal(ownReturnSummarySchema.safeParse({order_id:id,return_id:id,currency_code:'SAR',refund_amount:'100.00',status:'received',eligible:false,review_note:null}).success,true);
 const refund={order_id:id,currency_code:'SAR',amount:'104.00',status:'pending'};
 assert.equal(ownFailedRefundSchema.safeParse(refund).success,true);
 assert.equal(ownFailedRefundSchema.safeParse({...refund,account_id:id}).success,false);
 assert.equal(customerReturnRowSchema.safeParse({...row,refund_amount:'1e2'}).success,false);
});

import {browseParams,browseHref,shopId,accountParam} from '../apps/mobile/src/lib/shop-routes.ts';
test('route parameters are bounded and validated, not treated as prices or permissions',()=>{
 assert.deepEqual(browseParams({category:id,q:' %_ هاتف ',sort:'low',stock:'1'}),{category:id,query:'هاتف',sort:'low',inStock:true,allProducts:true});
 assert.deepEqual(browseParams({category:['bad'],q:['bad'],sort:'invalid',stock:'yes'}),{category:null,query:'',sort:'new',inStock:false,allProducts:false});
 assert.deepEqual(browseHref(browseParams({q:'هاتف',stock:'1'})),{pathname:'/browse',params:{q:'هاتف',stock:'1',all:'1'}});
 assert.equal(shopId('bad'),null);assert.equal(accountParam('orders'),'orders');assert.equal(accountParam('admin'),'menu');
});

import {authDestination,checkoutPhase} from '../apps/mobile/src/lib/checkout-presentation.ts';
test('post-login return target is allowlisted and checkout steps never imply payment',()=>{assert.equal(authDestination('cart'),'/cart');for(const v of [null,undefined,'https://external.invalid','/cart','orders',['cart']])assert.equal(authDestination(v),'/my-shop');assert.equal(checkoutPhase(false,false),1);assert.equal(checkoutPhase(false,true),2);assert.equal(checkoutPhase(true,true),3);});

import {checkoutAvailability} from '../apps/mobile/src/lib/checkout-presentation.ts';
test('preview quotation cannot expose reservation even after obtaining a price',()=>{
 assert.equal(checkoutAvailability(false,false).showReserve,false);
 assert.equal(checkoutAvailability(false,true).showReserve,false);
 assert.match(checkoutAvailability(false,true).message,/لم يُحجز المخزون/);
 assert.deepEqual(checkoutAvailability(true,false),{showReserve:false,message:null});
 assert.deepEqual(checkoutAvailability(true,true),{showReserve:true,message:null});
});

import {checkoutGate} from '../apps/mobile/src/lib/checkout-presentation.ts';
test('checkout launch requires both deployment permission and confirmed server cutover',()=>{for(const s of ['pending','failed','blocked','ready'])assert.equal(checkoutGate(false,s).enabled,false);for(const s of ['pending','failed','blocked'])assert.equal(checkoutGate(true,s).enabled,false);assert.equal(checkoutGate(true,'ready').enabled,true);});

import {checkoutCouponPreviewSchema,couponPreviewCodeSchema} from '../packages/validation/index.ts';
test('coupon preview normalizes integer-valued PostgreSQL decimals and verifies exact net and allocation',()=>{
 const q={region_id:id,address_id:id,currency:'SAR',rate_id:id,yer_per_unit:'125',lines:[{variant_id:id,quantity:2,unit_yer:'12500',unit_display:'100.00'}],products_yer:'25000',delivery_yer:'500',total_yer:'25500',products_display:'200.00',delivery_display:'4.00',total_display:'204.00',reserved:false};
 const p={simulation_only:true,campaign_id:id,campaign_kind:'percentage',campaign_amount:'10.00',currency:'SAR',minor_factor:100,products_discount_yer:'2500',delivery_discount_yer:'0',products_discount_display_minor:'2000',delivery_discount_display_minor:'0',net_total_yer:'23000',net_total_display_minor:'18400.00',line_discounts:[{variant_id:id,discount_yer:'2500',discount_display_minor:'2000'}]};
 const r=checkoutCouponPreviewSchema.parse({base_quote:q,preview:p});assert.equal(r.preview.net_total_display_minor,'18400');assert.equal(r.preview.campaign_amount,'10');
 assert.equal(couponPreviewCodeSchema.parse(' qa-10 '),'QA-10');assert.equal(couponPreviewCodeSchema.safeParse('a!').success,false);
 for(const patch of [{net_total_display_minor:'18401'},{net_total_display_minor:'18400.01'},{simulation_only:false},{line_discounts:[{variant_id:id,discount_yer:'2501',discount_display_minor:'2000'}]}])assert.equal(checkoutCouponPreviewSchema.safeParse({base_quote:q,preview:{...p,...patch}}).success,false);
 assert.equal(quoteSchema.safeParse({base_quote:q,preview:p}).success,false);
});

import {representativeOffers,recentSearches} from '../apps/mobile/src/lib/discovery.ts';
test('discovery picks a sellable loaded variant without moving product or inventing stock',()=>{const a={product_id:'a',variant_id:'a1',in_stock:false},b={product_id:'b',variant_id:'b1',in_stock:false},c={product_id:'a',variant_id:'a2',in_stock:true};assert.deepEqual(representativeOffers([a,b,c]),[c,b]);assert.deepEqual(representativeOffers([a,b]),[a,b]);});
test('recent searches are normalized, unique and bounded',()=>{assert.deepEqual(recentSearches(['هاتف','  هاتف  ','%_',null,'حاسوب'],'  هاتف '),['هاتف','حاسوب']);assert.equal(recentSearches(Array.from({length:20},(_,i)=>'q'+i)).length,8);});

import {comparisonSpecs} from '../apps/mobile/src/lib/comparison-specs.ts';
test('comparison aligns labeled specifications without inventing missing values',()=>{assert.deepEqual(comparisonSpecs([['اللون: أسود','المقاس: 10:20'],['المقاس: 12','الخامة: معدن']]),[{label:'اللون',values:['أسود','—']},{label:'المقاس',values:['10:20','12']},{label:'الخامة',values:['—','معدن']}]);assert.deepEqual(comparisonSpecs([['غير منظم'],[]]),[]);});

import {emptyComparison,toggleComparison,removeComparison,comparisonAllowed} from '../apps/mobile/src/lib/comparison-policy.ts';
test('comparison is opt-in and never mixes categories without explicit replacement',()=>{assert.equal(comparisonAllowed(undefined,'a'),false);assert.equal(comparisonAllowed(['a'],'b'),false);assert.equal(comparisonAllowed(['a'],'a'),true);let s=toggleComparison(emptyComparison(),'1','a');s=toggleComparison(s,'2','a');s=toggleComparison(s,'3','a');assert.deepEqual(toggleComparison(s,'4','a'),s);assert.deepEqual(toggleComparison(s,'5','b'),s);assert.deepEqual(toggleComparison(s,'5','b',true),{categoryId:'b',items:['5']});assert.deepEqual(removeComparison({categoryId:'b',items:['5']},'5'),emptyComparison())});

import {mergeAvailableOrderLines} from '../apps/mobile/src/lib/cart.ts';
test('reorder preserves existing lines and only adds available quantities within cart limits',()=>{const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002',c='00000000-0000-4000-8000-000000000003';const existing=[{variantId:a,quantity:98}],rows=[{variantId:a,quantity:2},{variantId:b,quantity:3},{variantId:c,quantity:1}];assert.deepEqual(mergeAvailableOrderLines(existing,rows,[{variant_id:a,in_stock:true,max_quantity:99},{variant_id:b,in_stock:true,max_quantity:99},{variant_id:c,in_stock:false,max_quantity:0}]),{lines:[...existing,{variantId:b,quantity:3}],added:1,skipped:2});assert.deepEqual(existing,[{variantId:a,quantity:98}])});


import {loadSupportTickets,loadSupportThread,loadArchivedSupport,addressPreferenceKeys} from '../packages/api/index.ts';
test('support reads pass cancellation through to the exact RPC and retain bounded validated responses',async()=>{
 const controller=new AbortController(),signal=controller.signal,calls=[];
 const ticket={id,order_id:null,subject:'QA support',state:'closed',created_at:'2026-12-09T00:00:00Z',updated_at:'2026-12-09T00:00:00Z'};
 const client={rpc(name,args){calls.push([name,args]);const data=name==='overback_support_ticket_thread'?{...ticket,messages:[]}:[ticket];return {abortSignal(s){calls.push(['abortSignal',s]);return this},then(resolve,reject){return Promise.resolve({data:signal.aborted?null:data,error:signal.aborted?Error('aborted'):null}).then(resolve,reject)}}}};
 assert.deepEqual(await loadSupportTickets(client,false,'closed',2,signal),{rows:[ticket],more:false});
 assert.deepEqual(await loadSupportThread(client,id,false,signal),{...ticket,messages:[]});
 assert.deepEqual(await loadArchivedSupport(client,id,1,signal),{rows:[ticket],more:false});
 assert.deepEqual(calls,[['overback_support_ticket_page',{p_staff:false,p_state:'closed',p_page:2}],['abortSignal',signal],['overback_support_ticket_thread',{p_ticket:id,p_staff:false}],['abortSignal',signal],['overback_own_archived_support_page',{p_user:id,p_page:1}],['abortSignal',signal]]);
 controller.abort();
 await assert.rejects(loadSupportTickets(client,false,null,0,signal),/aborted/);
});
test('default address query keys isolate both account and region',()=>{
 const other='34050000-0000-4000-8000-000000000031';
 assert.notDeepEqual(addressPreferenceKeys.own(id,id),addressPreferenceKeys.own(other,id));
 assert.notDeepEqual(addressPreferenceKeys.own(id,id),addressPreferenceKeys.own(id,other));
});

import {normalizePriceInput,rangeValues,priceAtRatio,nearestThumb,constrainedPrice} from '../apps/mobile/src/lib/price-range.ts';
test('dual thumb price range preserves endpoints, currency precision and prevents crossing',()=>{
 assert.deepEqual(rangeValues('','',100,1000),{min:100,max:1000});
 assert.deepEqual(rangeValues('900','200',100,1000),{min:200,max:900});
 assert.equal(priceAtRatio(0,0.15,11.29,2),0.15);
 assert.equal(priceAtRatio(1,0.15,11.29,2),11.29);
 assert.equal(priceAtRatio(.5,100,1000,0),550);
 assert.equal(nearestThumb(600,200,800),'max');
 assert.equal(nearestThumb(200,200,200,'max'),'max');
 assert.equal(nearestThumb(100,200,200),'min');
 assert.equal(nearestThumb(300,200,200),'max');
 assert.equal(constrainedPrice('min',900,200,800,100,1000),800);
 assert.equal(constrainedPrice('max',100,200,800,100,1000),200);
});

test('brand route filter is opt-in, bounded and round-trips only valid values',()=>{
 const key='EXPO_PUBLIC_OVERBACK_BROWSE_V3_ENABLED',previous=process.env[key];
 try{
  process.env[key]='false';assert.equal(Object.hasOwn(browseParams({brand:'Acme'}),'brand'),false);
  process.env[key]='true';const valid=browseParams({brand:' Acme '});assert.equal(valid.brand,'Acme');assert.equal(valid.allProducts,true);assert.equal(browseHref(valid).params.brand,'Acme');
  for(const brand of ['', 'x'.repeat(101), 'bad\u0001brand', ['Acme']])assert.equal(Object.hasOwn(browseParams({brand}),'brand'),false);
 }finally{if(previous===undefined)delete process.env[key];else process.env[key]=previous;}
});

import {resolveVariantOption} from '../apps/mobile/src/lib/variant-selection.ts';
test('variant selection preserves compatible values, switches to an available combination and never fabricates a SKU',()=>{
 const fields=['color','size'],rows=[{id:'black-S',available:true,values:{color:'أسود',size:'S'}},{id:'blue-L',available:true,values:{color:'أزرق',size:'L'}},{id:'blue-S',available:false,values:{color:'أزرق',size:'S'}},{id:'red-S',available:true,values:{color:'أحمر',size:'S'}},{id:'red-L',available:true,values:{color:'أحمر',size:'L'}}];
 assert.equal(resolveVariantOption(rows,fields,rows[0],'color','أزرق').id,'blue-L');
 assert.equal(resolveVariantOption(rows,fields,rows[0],'color','أحمر').id,'red-S');
 assert.equal(resolveVariantOption(rows,fields,rows[1],'color','أحمر').id,'red-L');
 assert.equal(resolveVariantOption(rows,fields,rows[0],'color','أخضر'),undefined);
});

test('custom axes select a real in-stock option and preserve compatible values',()=>{
 const fields=['النكهة','الوزن'],rows=[
 {id:'a',available:true,values:{'النكهة':'فراولة','الوزن':'500g'}},
 {id:'b',available:true,values:{'النكهة':'شوكولاتة','الوزن':'500g'}},
 {id:'c',available:false,values:{'النكهة':'شوكولاتة','الوزن':'1kg'}},
 ];
 assert.equal(resolveVariantOption(rows,fields,rows[0],'النكهة','شوكولاتة')?.id,'b');
 assert.equal(resolveVariantOption(rows,fields,rows[1],'الوزن','1kg'),undefined);
});

test('Arabic and Persian price input preserves decimal digits',()=>{
 assert.equal(normalizePriceInput(' ١٢٠٠٫٥٠ '),'1200.50');
 assert.equal(normalizePriceInput('۱۲۳.۴۵'),'123.45');
 assert.equal(normalizePriceInput('1,200'),'1,200');
});
test('repeat purchase checks combined quantity without replacing existing lines',()=>{
 const existing=[{variantId:id,quantity:1}],requested=[{variantId:id,quantity:3}];
 for(const max_quantity of [undefined,0,2,3,4]){
  const r=mergeAvailableOrderLines(existing,requested,[{variant_id:id,in_stock:true,max_quantity}]);
  assert.equal(r.added,max_quantity===4?1:0);
  assert.equal(r.lines[0].quantity,max_quantity===4?4:1);
  assert.equal(existing[0].quantity,1);
 }
});
import {searchPosProducts} from '../packages/api/index.ts';
test('exact POS scan preserves zeros, refuses ambiguous matches and filters by region',async()=>{
 const input={mode:'barcode',region_id:id,currency:'YER',search:'00001'};
 for(const n of [0,1,2]){
  const filters=[];
  const client={from(table){return {select(){return this},eq(k,v){filters.push([k,v]);return this},
   or(value){assert.equal(value,'barcode.eq.00001,sku.eq.00001');return this},
   order(){return this},limit(){return {data:table==='catalog_variants'?Array(n).fill({id}):[]}}}}};
  const r=await searchPosProducts(client,input);
  assert.equal(!!r.ambiguous,n===2);
  assert.equal(filters.some(([k,v])=>k==='variant_id'&&v===id),n===1);
  assert.ok(filters.some(([k,v])=>k==='region_id'&&v===id));
 }
});

import {reviewedOfferStatus} from '../apps/mobile/src/lib/reviewed-offer.ts';
test('product add requires the exact reviewed option, regional price and current availability',()=>{
 const offer={variant_id:id,product_id:'product',region_id:'taiz',currency_code:'YER',display_price:'5500',price_yer:'5500',in_stock:true};
 assert.equal(reviewedOfferStatus(offer,{...offer}),'ready');
 assert.equal(reviewedOfferStatus(offer,undefined),'unavailable');
 for(const changed of [{in_stock:false},{variant_id:'other'},{region_id:'aden'},{product_id:'other'},{currency_code:'SAR'}])assert.equal(reviewedOfferStatus(offer,{...offer,...changed}),'unavailable');
 for(const changed of [{display_price:'5800'},{price_yer:'5800'}])assert.equal(reviewedOfferStatus(offer,{...offer,...changed}),'changed');
});
