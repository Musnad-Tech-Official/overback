import test from 'node:test';
import assert from 'node:assert/strict';
import {samples,filterPreviewProducts,changePreviewQuantity,formatPreviewPrice} from '../apps/mobile/src/components/store-preview-data.ts';
test('category filtering and query compose',()=>{
 assert.deepEqual(filterPreviewProducts(samples,'phones','128','default').map(p=>p.id),[1]);
 assert.equal(filterPreviewProducts(samples,'home','128','default').length,0);
 assert.equal(filterPreviewProducts(samples,'all','   ','default').length,samples.length);
});
test('sort preserves the source catalog',()=>{
 const ids=samples.map(p=>p.id);
 const low=filterPreviewProducts(samples,'all','','low');
 const high=filterPreviewProducts(samples,'all','','high');
 assert.deepEqual(low.map(p=>p.price),[...low.map(p=>p.price)].sort((a,b)=>a-b));
 assert.deepEqual(high.map(p=>p.price),[...high.map(p=>p.price)].sort((a,b)=>b-a));
 assert.deepEqual(samples.map(p=>p.id),ids);
});
test('cart quantities are immutable, bounded and remove zero',()=>{
 const cart={1:2,2:3};
 assert.deepEqual(changePreviewQuantity(cart,1,20),{1:9,2:3});
 assert.deepEqual(changePreviewQuantity(cart,1,-2),{2:3});
 assert.deepEqual(cart,{1:2,2:3});
 assert.deepEqual(changePreviewQuantity({},1,-1),{});
});
test('preview currency has explicit Yemeni label',()=>assert.equal(formatPreviewPrice(14500),'14,500 ر.ي'));
