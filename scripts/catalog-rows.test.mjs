import {test} from 'node:test';
import assert from 'node:assert/strict';
import {groupVariantPrices, rowKey, rowLabel, records} from '../apps/dashboard/src/app/catalog/catalog-row.ts';

const variants = [{id:'blue', name_ar:'أزرق',catalog_products:[{name_ar:'قميص'}]}];
const regions = [{id:'south',name_ar:'عدن'},{id:'north',name_ar:'صنعاء'}];
const prices = [
  {variant_id:'blue',region_id:'south',price_yer:'1000.00'},
  {variant_id:'old',region_id:'south',price_yer:'2000.00'},
  {variant_id:'blue',region_id:'north',price_yer:'500.00'},
];

test('price groups preserve order, region and historical option rows even if the option is missing',()=>{
  const groups=groupVariantPrices(prices,variants);
  assert.deepEqual(groups,[
    {id:'blue',variant:variants[0],group:[prices[0],prices[2]]},
    {id:'old',variant:undefined,group:[prices[1]]},
  ]);
  assert.deepEqual(groupVariantPrices([],variants),[]);
  assert.deepEqual(prices.map(p=>rowKey(p,'prices')),['blue:south','old:south','blue:north']);
  assert.equal(rowKey({region_id:'north',currency_code:'SAR'},'rates'),'north:SAR');
});

test('catalog confirmation shows the correct product, option and region for both PostgREST relation shapes',()=>{
  const expected='قميص / أزرق / عدن';
  const single=[{...variants[0],catalog_products:variants[0].catalog_products[0]}];
  for (const input of [single,variants]) assert.equal(rowLabel(prices[0],'prices',regions,input),expected);
  assert.equal(rowLabel(prices[1],'prices',regions,variants),'— / عدن');
  assert.deepEqual(records([null,[],false,prices[0]]),[prices[0]]);
});

import {catalogBlocker} from '../apps/dashboard/src/app/catalog/catalog-row.ts';
test('Missing summary is unknown, not zero. Price and availability can be independently missing',()=>{
  assert.equal(catalogBlocker(undefined),null);
  assert.equal(catalogBlocker({}),null);
  assert.equal(catalogBlocker({option_count:0,available:'0',price_min:null}),'أضف خيار بيع');
  assert.equal(catalogBlocker({option_count:1,available:'0',price_min:null}),'أضف سعرًا وراجع المخزون');
  assert.equal(catalogBlocker({option_count:1,available:'0',price_min:'100'}),'راجع توفر المخزون');
  assert.equal(catalogBlocker({option_count:1,available:'1',price_min:null}),'أضف سعر بيع');
  assert.equal(catalogBlocker({option_count:2,available:'1',price_min:'100'}),null);
});
