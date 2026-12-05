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
