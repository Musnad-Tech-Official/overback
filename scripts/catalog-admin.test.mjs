import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCatalogMutation,canManageCatalog} from '../apps/dashboard/src/lib/catalog-admin.ts';
const id='12345678-1234-4234-8234-123456789abc';
function form(fields){const f=new FormData();for(const [k,v] of Object.entries(fields))f.set(k,v);return f;}
test('only owner/admin manages catalog',()=>{assert.equal(canManageCatalog('owner'),true);assert.equal(canManageCatalog('admin'),true);for(const role of ['customer','courier','inventory','accountant'])assert.equal(canManageCatalog(role),false);});
test('base currency cannot be disabled',()=>{assert.equal(parseCatalogMutation(form({section:'currencies',currency_code:'YER',active:'false'})),null);});
test('regional pricing validates exact whole positive YER and preserves compound key',()=>{const f={section:'prices',variant_id:id,region_id:id,active:'true',edit:'true',price_yer:'12500'};assert.deepEqual(parseCatalogMutation(form(f)),{table:'catalog_prices',key:{variant_id:id,region_id:id},values:{price_yer:'12500',active:true}});for(const value of ['0','-1','0.5','1e5','9999999999999'])assert.equal(parseCatalogMutation(form({...f,price_yer:value})),null);});
test('rate input uses decimal strings without float conversion',()=>{const f={section:'rates',region_id:id,currency_code:'SAR',yer_per_unit:'100.12345678'};assert.equal(parseCatalogMutation(form(f)).values.yer_per_unit,'100.12345678');for(const value of ['0','0.00000000','-1','1e2','1.123456789'])assert.equal(parseCatalogMutation(form({...f,yer_per_unit:value})),null);});
test('product image requires safe HTTPS and mutation allowlist',()=>{const f={section:'products',category_id:id,name_ar:'منتج',active:'false',description:'وصف',image_url:'https://example.com/image.png',role:'owner',user_id:id};const p=parseCatalogMutation(form(f));assert.equal(p.values.image_url,f.image_url);assert.equal('role' in p.values,false);for(const value of ['javascript:alert(1)','http://example.com/x','https://a:b@example.com/x'])assert.equal(parseCatalogMutation(form({...f,image_url:value})),null);});

test('delivery fee allows explicit zero and rejects invalid decimals',()=>{const f={section:'delivery',region_id:id,name_ar:'منطقة',active:'true',fee_yer:'0'};assert.equal(parseCatalogMutation(form(f)).values.fee_yer,'0');for(const fee of ['-1','1.5','1e3','9999999999999'])assert.equal(parseCatalogMutation(form({...f,fee_yer:fee})),null);});

test('gallery and specifications are bounded, validated and editable',()=>{const f={section:'products',category_id:id,name_ar:'منتج',active:'true',gallery_urls:'https://example.invalid/a.png\nhttps://example.invalid/b.png',specifications:'اللون: أسود\nالمقاس: 10'};assert.equal(parseCatalogMutation(form(f)).values.gallery_urls.length,2);assert.equal(parseCatalogMutation(form(f)).values.specifications.length,2);assert.equal(parseCatalogMutation(form({...f,gallery_urls:'http://example.invalid/a'})),null);assert.equal(parseCatalogMutation(form({...f,specifications:'bad'})),null);});

import {promotionCampaignSchema} from '../packages/validation/index.ts';
test('promotion drafts reject invalid coupon, discount, dates and limits',()=>{
 const valid={title:'QA',code:'QA10',kind:'percentage',amount:10,minimum_yer:0,region_id:null,starts_at:'2026-12-07T00:00:00+03:00',ends_at:'2026-12-08T00:00:00+03:00',max_uses:10,max_per_customer:1};
 assert.equal(promotionCampaignSchema.safeParse(valid).success,true);
 for(const invalid of [{code:'qa10'},{amount:101},{amount:1.5},{kind:'free_delivery',amount:1},{ends_at:valid.starts_at},{max_per_customer:11},{minimum_yer:-1}])assert.equal(promotionCampaignSchema.safeParse({...valid,...invalid}).success,false);
});

import {simulateDraft} from '../apps/dashboard/src/lib/promotion-simulation.ts';
test('draft calculator uses exact integer arithmetic and caps discounts',()=>{assert.deepEqual(simulateDraft('percentage','10','0','109','20'),{eligible:true,discount:'10',total:'119'});assert.deepEqual(simulateDraft('fixed_yer','500','0','100','20'),{eligible:true,discount:'100',total:'20'});assert.deepEqual(simulateDraft('free_delivery','0','100','99','20'),{eligible:false,discount:'0',total:'119'});assert.equal(simulateDraft('percentage','101','0','100','0'),null);assert.equal(simulateDraft('fixed_yer','1.2','0','100','0'),null);});
