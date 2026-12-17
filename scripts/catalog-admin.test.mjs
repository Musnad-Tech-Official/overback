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

import {courierRows,courierView,courierPhone,courierCustody} from '../apps/dashboard/src/lib/courier-workspace.ts';
test('courier workspace filters only authorized page rows, keeps currencies separate and rejects unsafe phone links',()=>{const rows=[{status:'delivered',currency_code:'SAR',collected_amount:'0.10',settled_at:null},{status:'out_for_delivery',currency_code:'YER',collected_amount:null,settled_at:null},{status:'delivered',currency_code:'SAR',collected_amount:'0.20',settled_at:null},{status:'delivered',currency_code:'YER',collected_amount:'1000',settled_at:null},{status:'delivered',currency_code:'SAR',collected_amount:'99',settled_at:'2026-01-01'}];assert.equal(courierView('unknown'),'all');assert.equal(courierRows(rows,'tasks').length,1);assert.equal(courierRows(rows,'cash').length,3);assert.equal(courierRows(rows,'all')[0].status,'out_for_delivery');assert.deepEqual(courierCustody(rows),[{currency:'SAR',amount:'0.30'},{currency:'YER',amount:'1000.00'}]);assert.equal(courierPhone('777 000 000'),'tel:777000000');assert.equal(courierPhone('javascript:alert(1)'),null);});

test('category comparison requires explicit feature flag and boolean, old form preserves setting',()=>{const prev=process.env.OVERBACK_COMPARISON_ENABLED;const base={section:'categories',id,name_ar:'أجهزة',sort_order:'0',active:'true'};try{delete process.env.OVERBACK_COMPARISON_ENABLED;assert.equal(parseCatalogMutation(form({...base,comparison_enabled:'true'})),null);assert.equal('comparison_enabled' in parseCatalogMutation(form(base)).values,false);process.env.OVERBACK_COMPARISON_ENABLED='true';assert.equal(parseCatalogMutation(form({...base,comparison_enabled:'true'})).values.comparison_enabled,true);assert.equal(parseCatalogMutation(form({...base,comparison_enabled:'false'})).values.comparison_enabled,false);assert.equal(parseCatalogMutation(form({...base,comparison_enabled:'yes'})),null)}finally{if(prev===undefined)delete process.env.OVERBACK_COMPARISON_ENABLED;else process.env.OVERBACK_COMPARISON_ENABLED=prev}});

import {campaignTiming,campaignTimingFilter} from '../apps/dashboard/src/lib/promotion-simulation.ts';
test('campaign windows distinguish schedule from approval, with inclusive start and exclusive end',()=>{const a='2026-12-08T00:00:00+03:00',b='2026-12-09T00:00:00+03:00',start=Date.parse(a),end=Date.parse(b);assert.equal(campaignTiming(a,b,start-1),'scheduled');assert.equal(campaignTiming(a,b,start),'current');assert.equal(campaignTiming(a,b,end-1),'current');assert.equal(campaignTiming(a,b,end),'expired');assert.equal(campaignTiming(b,a,start),'invalid');assert.equal(campaignTiming(null,b,start),'invalid');assert.equal(campaignTimingFilter('expired'),'expired');assert.equal(campaignTimingFilter('other'),'');});

import {parseGroupRequirements} from '../apps/dashboard/src/lib/promotion-group.ts';
test('group editor accepts only distinct bounded variant requirements and explicit empty group',()=>{
 const a='34050000-0000-4000-8000-000000000030',b='34050000-0000-4000-8000-000000000031',rows=[{variant_id:b,quantity:2},{variant_id:a,quantity:1}],parse=x=>parseGroupRequirements(JSON.stringify(x));
 assert.deepEqual(parse([]),[]);assert.deepEqual(parse(rows),[rows[1],rows[0]]);
 for(const x of [[rows[0]],[rows[0],rows[0]],[rows[0],{variant_id:a,quantity:0}],[rows[0],{variant_id:a,quantity:100}],[rows[0],{variant_id:a,quantity:'1'}],[rows[0],{variant_id:'invalid',quantity:1}],[rows[0],{...rows[1],extra:true}],null])assert.equal(parse(x),null);
 assert.equal(parseGroupRequirements('bad json'),null);
});

import {generateCouponCode,campaignDateDefaults,campaignAmount} from '../apps/dashboard/src/lib/campaign-defaults.ts';
test('coupon creation proposes a secure code and Yemen-local seven-day window',()=>{const codes=Array.from({length:128},()=>generateCouponCode());assert.ok(codes.every(x=>/^OB-[A-F0-9]{12}$/.test(x)));assert.equal(new Set(codes).size,codes.length);assert.deepEqual(campaignDateDefaults(Date.parse('2026-12-09T22:15:40Z')),{start:'2026-12-10T01:15',end:'2026-12-17T01:15'});assert.equal(campaignAmount('free_delivery','99'),0);assert.equal(campaignAmount('percentage','10'),10);assert.equal(Number.isNaN(campaignAmount('fixed_yer','')),true)});

import {generateRecordCode,formatRecordCode} from '../apps/dashboard/src/lib/record-code.ts';
test('generated record codes fit catalog validation and preserve distinct namespaces',()=>{for(const kind of ['sku','region']){const codes=Array.from({length:64},()=>generateRecordCode(kind));assert.equal(new Set(codes).size,codes.length);assert.ok(codes.every(code=>kind==='sku'?/^SKU-[A-F0-9]{12}$/.test(code):/^region-[a-f0-9]{12}$/.test(code)));}assert.equal(formatRecordCode('sku','abcdef123456'),'SKU-ABCDEF123456');assert.equal(formatRecordCode('region','ABCDEF123456'),'region-abcdef123456');assert.throws(()=>formatRecordCode('sku','invalid'));});

import {financeIdentityFromId} from '../apps/dashboard/src/lib/record-code.ts';
test('finance account code is deterministic for idempotent creation and has no user-supplied secret',()=>{const id='A107EB38-0000-4000-8000-000000000001',key=financeIdentityFromId(id);assert.equal(key,'account-a107eb38-0000-4000-8000-000000000001');assert.equal(financeIdentityFromId(id.toLowerCase()),key);assert.match(key,/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/);assert.equal(financeIdentityFromId('secret'),null)});

test('optional product brand is gated, trimmed, bounded and preserves legacy forms',()=>{
 const before=process.env.OVERBACK_SEARCH_V2_ENABLED,base={section:'products',category_id:id,name_ar:'منتج',active:'true'};
 try{delete process.env.OVERBACK_SEARCH_V2_ENABLED;assert.equal(parseCatalogMutation(form({...base,brand_name:'Example'})),null);
 process.env.OVERBACK_SEARCH_V2_ENABLED='true';
 assert.equal(parseCatalogMutation(form({...base,brand_name:' Example '})).values.brand_name,'Example');
 assert.equal(parseCatalogMutation(form({...base,brand_name:''})).values.brand_name,null);
 assert.equal(Object.hasOwn(parseCatalogMutation(form(base)).values,'brand_name'),false);
 assert.equal(parseCatalogMutation(form({...base,brand_name:'a'.repeat(101)})),null);
 assert.equal(parseCatalogMutation(form({...base,brand_name:'abc\ndef'})),null);
 }finally{if(before===undefined)delete process.env.OVERBACK_SEARCH_V2_ENABLED;else process.env.OVERBACK_SEARCH_V2_ENABLED=before}
});

import {parseInitialOptions,parseInitialPrices} from '../apps/dashboard/src/lib/product-option-builder.ts';
test('initial product options validate before draft insertion',()=>{
 const row={color_ar:'أسود',size_ar:'M',capacity_ar:null,material_ar:null};
 const request=(mode,rows=[])=>{const data=form({mode});for(const r of rows)data.append('option',typeof r==='string'?r:JSON.stringify(r));return data};
 assert.equal(parseInitialOptions(form({})),undefined);
 assert.equal(parseInitialOptions(request('later')),undefined);
 assert.deepEqual(parseInitialOptions(request('simple')),{simple:true,rows:[]});
 assert.deepEqual(parseInitialOptions(request('multiple',[row])),{simple:false,rows:[row]});
 for(const invalid of [request('later',[row]),request('simple',[row]),request('multiple'),request('multiple',['bad']),request('multiple',[row,row]),request('multiple',[row,{...row,size_ar:'m'}]),request('multiple',Array(51).fill(row)),request('unknown')])assert.equal(parseInitialOptions(invalid),null);
});

test('initial regional prices preserve integer YER and enforce matrix bounds',()=>{
 const region='34050000-0000-4000-8000-000000000030',second='34050000-0000-4000-8000-000000000031';
 const request=(rows)=>{const data=new FormData();for(const [key,value] of rows){data.append('initial_price_region',key);data.append('initial_price_'+key,value);}return data;};
 assert.deepEqual(parseInitialPrices(request([]),0),[]);
 assert.deepEqual(parseInitialPrices(request([[region,'12500'],[second,'']]),2),[{region_id:region,price:'12500'}]);
 for(const value of ['0','-1','1.5','1e3','9999999999999'])assert.equal(parseInitialPrices(request([[region,value]]),1),null);
 assert.equal(parseInitialPrices(request([[region,'10']]),0),null);
 assert.equal(parseInitialPrices(request([[region,'10'],[second,'20']]),101),null);
 assert.equal(parseInitialPrices(request([[region,'10'],[region,'20']]),1),null);
 assert.equal(parseInitialPrices(request([['bad','10']]),1),null);
 assert.equal(parseInitialPrices(form({initial_price_region:region}),1),null);
});

import {buildCustomOptions,parseCustomOptions} from '../apps/dashboard/src/lib/custom-option-builder.ts';
test('custom axes generate bounded unique combinations and validate canonical names',()=>{
 const result=buildCustomOptions([{name:'النكهة',values:'فراولة، شوكولاتة'},{name:'الوزن',values:'500g, 1kg'}]);assert.equal(result.rows.length,4);assert.equal(result.error,'');
 assert.deepEqual(parseCustomOptions(result.rows),result.rows);assert.equal(parseCustomOptions([result.rows[0],result.rows[0]]),null);
 assert.ok(buildCustomOptions([{name:'Size',values:'a,b'},{name:'size',values:'c'}]).error);
 assert.ok(buildCustomOptions([{name:'الوزن',values:Array.from({length:51},(_,i)=>String(i)).join(',')}]).error);
 assert.equal(parseCustomOptions([[{name:'A',value:'1'}],[{name:'B',value:'2'}]]),null);
});

import {parseInitialCustomOptions} from '../apps/dashboard/src/lib/custom-option-builder.ts';
test('initial custom options reject mixed and malformed requests',()=>{
 const data=new FormData();data.set('mode','custom');data.append('custom_option',JSON.stringify([{name:'النكهة',value:'فراولة'}]));
 assert.deepEqual(parseInitialCustomOptions(data),[[{name:'النكهة',value:'فراولة'}]]);
 data.append('option','{}');assert.equal(parseInitialCustomOptions(data),null);data.delete('option');
 data.set('mode','simple');assert.equal(parseInitialCustomOptions(data),null);data.delete('custom_option');assert.equal(parseInitialCustomOptions(data),undefined);
});

import {parseInitialPricePlan,optionKey} from '../apps/dashboard/src/lib/product-option-builder.ts';
test('initial price plan maps distinct prices to validated option identities, not positions',()=>{
 const a=optionKey({color_ar:'أسود',size_ar:null,capacity_ar:null,material_ar:null}),b=optionKey({color_ar:'أبيض',size_ar:null,capacity_ar:null,material_ar:null});
 const region='34050000-0000-4000-8000-000000000030',second='34050000-0000-4000-8000-000000000031';
 const cell=(f,k,r,p)=>{const token=JSON.stringify([k,r]);const index=f.getAll('initial_price_cell').length;f.append('initial_price_cell',token);f.append('initial_cell_'+index,p);};
 const individual=new FormData();cell(individual,b,region,'13000');cell(individual,a,region,'12000');cell(individual,a,second,'');
 assert.deepEqual(parseInitialPricePlan(individual,[a,b]),[{option_key:b,region_id:region,price:'13000'},{option_key:a,region_id:region,price:'12000'}]);
 assert.equal(parseInitialPricePlan(individual,[a]),null);
 const uniform=new FormData();uniform.append('initial_price_region',region);uniform.append('initial_price_'+region,'1000');
 assert.deepEqual(parseInitialPricePlan(uniform,[a,b]),[a,b].map(option_key=>({option_key,region_id:region,price:'1000'})));
 const mixed=new FormData();cell(mixed,a,region,'100');mixed.append('initial_price_region',region);assert.equal(parseInitialPricePlan(mixed,[a,b]),null);
 const duplicate=new FormData();cell(duplicate,a,region,'100');cell(duplicate,a,region,'200');assert.equal(parseInitialPricePlan(duplicate,[a,b]),null);
 for(const value of ['0','1.5','-1','1e3']){const f=new FormData();cell(f,a,region,value);assert.equal(parseInitialPricePlan(f,[a,b]),null);}
 assert.equal(parseInitialPricePlan(uniform,[a,a]),null);
});

import {catalogImportV2Schema} from '../packages/validation/index.ts';
test('custom import validates full product families, labels and unique identifiers',()=>{
 const category_id='34050000-0000-4000-8000-000000000010';
 const a={name_ar:'النكهة: فراولة',sku:'QA-CUST-A',barcode:null,custom_attributes:[{name:'النكهة',value:'فراولة'}]};
 const b={name_ar:'النكهة: شوكولاتة',sku:'QA-CUST-B',barcode:null,custom_attributes:[{name:'النكهة',value:'شوكولاتة'}]};
 const p={category_id,name_ar:'منتج',description:'',variants:[a,b]};
 assert.equal(catalogImportV2Schema.safeParse([p]).success,true);
 assert.equal(catalogImportV2Schema.safeParse([p,{...p,variants:[{name_ar:'قياسي',sku:'QA-FIXED',barcode:null}]}]).success,true);
 for(const variants of [[a,{...b,sku:a.sku}],[a,{...a,sku:b.sku}],[a,{name_ar:'قياسي',sku:'QA-FIXED',barcode:null}],[a,{...b,name_ar:'wrong'}],[a,{...b,name_ar:'الوزن: 1kg',custom_attributes:[{name:'الوزن',value:'1kg'}]}]])assert.equal(catalogImportV2Schema.safeParse([{...p,variants}]).success,false);
});

import {pricingEditSnapshot,parsePricingEditSnapshot,isPricingSetting} from '../apps/dashboard/src/lib/catalog-admin.ts';
test('pricing settings require exact bounded concurrency snapshots; rate identity is not rounded',()=>{
 assert.equal(isPricingSetting('products'),false);assert.equal(isPricingSetting('rates'),true);
 for(const [section,row,expected] of [
 ['regions',{name_ar:'تعز',active:true,id},{name_ar:'تعز',active:true}],
 ['delivery',{name_ar:'المدينة',active:true,fee_yer:0},{name_ar:'المدينة',active:true,fee_yer:'0'}],
 ['currencies',{enabled:false,code:'SAR'},{enabled:false}],
 ['rates',{rate_id:id,yer_per_unit:'123.12345678'},{rate_id:id}]
 ]){
  assert.deepEqual(pricingEditSnapshot(section,row),expected);
  assert.deepEqual(parsePricingEditSnapshot(section,JSON.stringify(expected)),expected);
  assert.equal(parsePricingEditSnapshot(section,JSON.stringify({...expected,unexpected:true})),null);
  assert.equal(parsePricingEditSnapshot(section,null),null);
 }
 assert.equal(parsePricingEditSnapshot('rates','{"rate_id":"bad"}'),null);
 assert.equal(parsePricingEditSnapshot('currencies','{"enabled":"true"}'),null);
 assert.equal(parsePricingEditSnapshot('delivery','{"name_ar":"حي","active":true,"fee_yer":"-1"}'),null);
});

import {priceEditSnapshot,parsePriceEditSnapshot} from '../apps/dashboard/src/lib/catalog-admin.ts';
test('single region price edit token validates exact price and active state',()=>{
 assert.deepEqual(priceEditSnapshot({price_yer:'12500',active:false}),{price_yer:'12500',active:false});
 assert.deepEqual(parsePriceEditSnapshot('{"price_yer":"12500","active":true}'),{price_yer:'12500',active:true});
 for(const raw of [null,'{}','[]','{"price_yer":"0","active":true}','{"price_yer":"12500","active":"true"}','{"price_yer":"12500","active":true,"region_id":"unexpected"}'])assert.equal(parsePriceEditSnapshot(raw),null);
});

import {collectionAmount,sameCollectionAmount} from '../apps/dashboard/src/lib/courier-workspace.ts';
test('collection accepts Arabic digits and exact fractions without interpreting grouping or rounding',()=>{
 assert.equal(collectionAmount(' ٣٠٤٫٠٥ '),'304.05');
 assert.ok(sameCollectionAmount('۳۰۴٫۰','304.00'));
 assert.ok(sameCollectionAmount('9007199254740993.01','9007199254740993.01'));
 assert.equal(sameCollectionAmount('9007199254740993.00','9007199254740993.01'),false);
 for (const invalid of ['','٣٠٤،٠٥','٣٬٠٤٠','304.001','3e2','-1','.5','1,000','∞'])assert.equal(collectionAmount(invalid),null);
});
