import {createServer} from 'node:http';
import {createHmac} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {setTimeout as sleep} from 'node:timers/promises';
import {join} from 'node:path';

const requireTool=createRequire(join(process.env.OVERBACK_BROWSER_TOOL_DIR,'package.json'));
const {chromium}=requireTool('playwright');
const alertsOffReceiptOnly=process.env.OVERBACK_QA_RECEIPT_ALERTS_OFF==='true';
const output=alertsOffReceiptOnly?'/tmp/overback-receipt-alerts-off-qa':'/tmp/overback-dashboard-browser-qa';
await mkdir(output,{recursive:true});
let authRequests=0,releaseAuth,authStatus=400,logs='',child,browser;
let membershipRole='owner';
let reportFixture=false,reportReads=0,reportUnbalanced=false,duplicateGroup=false;
let inventoryExportFixture=false,inventoryExportReads=0,stockMovementFixture=false,stockMovementReads=0;
let inventoryLookupFixture=false,inventoryLookupEmpty=false,receiptSearchFixture=false;const inventoryLookupReads=[],receiptSearchReads=[];
const fixtureId=n=>'507eb380-0000-4000-8000-'+String(n).padStart(12,'0');
const deliveredId='a107eb38-0000-4000-8000-000000000001',preparingId='b107eb38-0000-4000-8000-000000000002',variantId=fixtureId(30),addressId=fixtureId(31),regionId=fixtureId(32);
const qaOrder=(id,status,recipient,phone)=>({id,customer_id:fixtureId(33),status,payment_method:'cash_on_delivery',currency_code:'YER',created_at:'2026-12-07T00:00:00Z',address_snapshot:{address_id:addressId,region_id:regionId,area_id:fixtureId(34),recipient,phone,details:'عنوان الاختبار',area_name:'منطقة الاختبار',region_name:'مدينة الاختبار'},quote:{region_id:regionId,address_id:addressId,currency:'YER',rate_id:null,yer_per_unit:'1',lines:[{variant_id:variantId,quantity:2,unit_yer:'1000',unit_display:'1000'}],products_yer:'2000',delivery_yer:'500',total_yer:'2500',products_display:'2000',delivery_display:'500',total_display:'2500',reserved:false},customer_order_lines:[{variant_id:variantId,product_name:'منتج الاختبار',variant_name:'قياسي',sku:'QA-1',quantity:2}]});
const qaOrders=[qaOrder(deliveredId,'delivered','عميل المرتجع','777111222'),qaOrder(preparingId,'preparing','عميل التجهيز','777333444')];
const qaCouriers=Array.from({length:6},(_,i)=>({user_id:fixtureId(40+i),label:'مندوب الاختبار '+(i+1)}));
let assigned=null,assignmentRequests=0,preparationRequests=0,courierLookupFailure=false,assignmentFailure=false;const orderQueries=[];let legacyOrders=false;
const qaPayment={id:'507eb380-0000-4000-8000-000000000077',kind:'wallet',provider:'QA wallet',beneficiary:'QA owner',account_number:'QA-WALLET',currency_code:'YER',region_id:null,instructions:'QA only',active:false,logo_path:'payment-logos/507eb380-0000-4000-8000-000000000078.png'};
const transferFixtureTime=Date.now();
const qaTransfer=(id,hours)=>({order_id:fixtureId(id),destination_id:qaPayment.id,destination_snapshot:{kind:qaPayment.kind,provider:qaPayment.provider,beneficiary:qaPayment.beneficiary,account_number:qaPayment.account_number,instructions:qaPayment.instructions,currency_code:'YER',logo_path:null},currency_code:'YER',expected_amount:'1500',status:'submitted',proof_due_at:new Date(transferFixtureTime+3600000).toISOString(),submitted_at:new Date(transferFixtureTime-hours*3600000).toISOString(),reviewed_at:null,receipt_path:null,customer_reference:'QA-'+id,verified_reference:null,verified_amount:null,review_note:null});
const qaTransferRows=[qaTransfer(212,1),qaTransfer(211,48)],transferQueueReads=[];
const refundFixture={order_id:fixtureId(291),account_id:fixtureId(292),currency_code:'SAR',amount:'104.000000',account_label:'محفظة الاختبار',created_at:'2026-12-13T10:00:00Z',status:'pending',reference:null};
let inspectFixture=false,inspectionWrites=0;
const partialFixture={id:fixtureId(490),order_id:deliveredId,reason:'QA mixed return',currency_code:'SAR',refund_amount:'200.00',created_at:'2026-12-13T10:00:00Z',status:'approved',restock:null,refund_account_id:null};
let refundWrites=0,refundReads=0;
let proofState='original';
const proofReads=[],rejectionAttempts=[];
let receiptVersionReads=0,receiptVerifyCalls=0;
let destinationDeleted=false,deleteCalls=0,deleteBlocked=true,qaPaymentAccountState=null;
const qaCampaign={id:fixtureId(86),title:'QA archived campaign',code:'QARESTORE',kind:'percentage',amount:10,minimum_yer:0,region_id:null,starts_at:'2026-12-07T00:00:00Z',ends_at:'2026-12-31T00:00:00Z',max_uses:5,max_per_customer:1,archived:true,preview_enabled:false,preview_approved_by:null,preview_approved_at:null,created_at:'2026-12-07T00:00:00Z'};let restoreCalls=0,referralSummaryCalls=0,couponLive=false,couponLiveWrites=0,groupFixture=false,groupWrites=0,groupLookupReads=0;
const groupOptions=[{id:fixtureId(201),name_ar:'متغير أ',sku:'QA-GROUP-A',catalog_products:{name_ar:'منتج مجموعة أ',active:true,catalog_categories:{active:true}}},{id:fixtureId(202),name_ar:'متغير ب',sku:'QA-GROUP-B',catalog_products:{name_ar:'منتج مجموعة ب',active:true,catalog_categories:{active:true}}}];
const qaExchange={return_id:fixtureId(91),order_id:deliveredId,desired:'QA replacement',created_at:'2026-12-07T00:00:00Z',replacement_order_id:null,status:'awaiting_replacement'};let exchangeLinkCalls=0;
const qaDeletion={id:fixtureId(96),user_id:fixtureId(97),state:'requested',requested_at:'2026-12-07T00:00:00Z',email:'privacy-qa@example.invalid',has_orders:true,has_holds:true,staff_account:false};let deletionReviews=0;
let qaInformation=null,informationWrites=0;
let qaShelf=null,shelfWrites=0,shelfFixture=false;
let manualFixture=false,manualSaved=null,manualAttempts=0,manualQuote=null,manualTransfer=null,manualProof=false,manualUploads=0,manualSubmits=0;
let applicationState='none',applicationSubmissions=0,decisionRequests=0,releaseDecision;
let holdUser=false,releaseUser,userGate,userRequests=0;
let readinessRequests=0,openingFixture=false,financeAccountRequests=0,createdFinanceAccount=null;
let heldModule='',moduleRequests=0,moduleGate,releaseModule;
let promotionRegionReads=0;
let holdMetrics=false,releaseMetrics,metricsGate,metricRequests=0;
let holdCatalog=false,releaseCatalog,catalogGate,catalogRequests=0,catalogMetricRequests=0;
let lifecycleFixture=false,visibilityChanges=0;
const fixedReceiptId=fixtureId(987),fixedReceiptRequests=[];
let fixedReceiptMode=false, failProductStock=false, renameProductFixture=false;
const quickProductId=fixtureId(988),quickVariantId=fixtureId(989);
let quickCreateFixture=false,quickProduct=null,quickOptionCalls=0,quickPriceCalls=0;
let initialCreateFixture=false,initialCreatedProduct=null,initialCreatedVariants=[],initialSavedPrices=[];
let customTransferFixture=false,customImportCalls=0;
const initialProductId=fixtureId(950),initialVariantIds=[fixtureId(951),fixtureId(952)];

const qaSupplier={id:fixtureId(84),name_ar:'مورد الاختبار',phone:null,notes:null,active:true};
const qaBanner={id:fixtureId(85),title:'شريحة الاختبار',subtitle:'',image_url:'https://overback-qa.invalid/banner.png',desktop_image_url:null,cta:'',target_kind:'none',product_id:null,category_id:null,region_id:null,sort_order:0,active:true,starts_at:null,ends_at:null};
let supplierChanges=0,bannerChanges=0;
const qaCategory={id:fixtureId(79),name_ar:'تصنيف الاختبار',sort_order:0,active:true};
let categoryFixture=false,categoryReorders=0,categoryDeletes=0;
let rateFixture=false,rateAttempts=0,rateWrites=0;
const rateOriginal='123456789012345.12345678',rateConcurrent='123456789012345.87654321';
let qaRate={region_id:regionId,currency_code:'SAR',yer_per_unit:rateOriginal,rate_id:fixtureId(177),effective_at:'2026-12-13T00:00:00Z'};
let categoryRows=[{id:fixtureId(174),name_ar:'تصنيف مرتبط',sort_order:10,active:false},{id:fixtureId(175),name_ar:'تصنيف فارغ',sort_order:20,active:false},{id:fixtureId(176),name_ar:'تصنيف نشط',sort_order:30,active:true}];
const catalogCodeReads=[];
const qaProduct={id:fixtureId(80),name_ar:'منتج دورة الحياة',category_id:qaCategory.id,active:true,archived_at:null,image_url:null,description:''};
const qaStaff={user_id:fixtureId(83),email:'employee@example.invalid',role:'courier',active:true,created_at:'2026-12-07T00:00:00Z'};
let courierFixture=null;
const courierWrites=[];
let holdCourier=false,releaseCourier,courierGate,courierRequests=0;
const qaUser={id:'507eb380-0000-4000-8000-000000000001',aud:'authenticated',role:'authenticated',email:'qa@example.invalid',email_confirmed_at:'2026-01-01T00:00:00Z',created_at:'2026-01-01T00:00:00Z',app_metadata:{provider:'email',providers:['email']},user_metadata:{},is_anonymous:false};
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const jwtBody=b64({alg:'HS256',typ:'JWT'})+'.'+b64({sub:qaUser.id,aud:'authenticated',role:'authenticated',exp:Math.floor(Date.now()/1000)+3600,iat:Math.floor(Date.now()/1000),session_id:'507eb380-0000-4000-8000-000000000002'});
const qaToken=jwtBody+'.'+createHmac('sha256','loopback-only-test-signing-key').update(jwtBody).digest('base64url');
function json(res,status,body){res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(body));}
const auth=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');
 if(req.method==='POST'&&url.pathname==='/auth/v1/token'&&url.searchParams.get('grant_type')==='password'){
  authRequests++;
  req.resume();
  await new Promise(resolve=>{releaseAuth=resolve});
  if(authStatus===200){json(res,200,{access_token:qaToken,refresh_token:'loopback-only-test-refresh',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user:qaUser});return;}
  res.writeHead(authStatus,{'Content-Type':'application/json','x-sb-error-code':authStatus===429?'over_request_rate_limit':'invalid_credentials'});
  res.end(JSON.stringify({code:authStatus===429?'over_request_rate_limit':'invalid_credentials',msg:'Local test rejection'}));
 }else if(req.headers.authorization==='Bearer '+qaToken){
  if(initialCreateFixture&&url.pathname==='/rest/v1/rpc/overback_correct_custom_option'){
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);
   assert.equal(body.p_product,initialProductId);assert.equal(body.p_variant,initialVariantIds[0]);
   assert.deepEqual(body.p_expected,[{name:'التغليف',value:'صندوق'}]);assert.deepEqual(body.p_values,[{name:'التغليف',value:'علبة'}]);
   const row=initialCreatedVariants.find(v=>v.id===body.p_variant);assert.ok(row);row.custom_attributes=body.p_values;row.name_ar='التغليف: علبة';
   json(res,200,'corrected');return;
  }
  if(customTransferFixture&&url.pathname==='/rest/v1/rpc/overback_import_catalog_drafts_v2'){
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);
   assert.deepEqual(body.p_rows,[{category_id:qaCategory.id,name_ar:'QA custom transfer',description:'',variants:[{name_ar:'التغليف: صندوق',sku:'QA-TRANSFER-CUSTOM',barcode:null,custom_attributes:[{name:'التغليف',value:'صندوق'}]}]}]);
   customImportCalls++;json(res,200,1);return;
  }
  if(customTransferFixture&&req.method==='GET'&&url.pathname==='/rest/v1/catalog_products'&&url.searchParams.get('select')?.includes('catalog_variants(')){
   assert.ok(url.searchParams.get('select').includes('custom_attributes'));
   json(res,200,[{...initialCreatedProduct,catalog_variants:initialCreatedVariants}]);return;
  }
  if(fixedReceiptMode&&url.pathname==='/rest/v1/rpc/overback_post_inventory'){
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);
   assert.equal(body.p_operation,'receive');
   assert.match(body.p_request_id,/^[0-9a-f-]{36}$/i);
   assert.equal(body.p_payload.supplier_id,qaSupplier.id);
   assert.equal(body.p_payload.supplier_reference,'QA-FIX-987');
   fixedReceiptRequests.push(body);
   if(fixedReceiptRequests.length===1){json(res,503,{message:'Fixture connection loss',code:'08006'});return;}
   assert.equal(fixedReceiptRequests.length,2);assert.deepEqual(body,fixedReceiptRequests[0]);
   json(res,200,{receipt_id:fixedReceiptId});return;
  }
  if(alertsOffReceiptOnly&&fixedReceiptMode&&req.method==='GET'&&url.pathname==='/rest/v1/purchase_receipts'){
   json(res,200,[{id:fixedReceiptId,supplier_id:qaSupplier.id,supplier_reference:'QA-FIX-987',total_yer:'1000',received_at:'2026-12-19T00:00:00Z'}]);return;
  }
  if(fixedReceiptMode&&url.pathname==='/rest/v1/rpc/overback_inventory_receipt_detail'){
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);
   assert.deepEqual(body,{p_receipt:fixedReceiptId,p_page:0});
   json(res,200,{id:fixedReceiptId,supplier_name:qaSupplier.name_ar,supplier_reference:'QA-FIX-987',received_at:'2026-12-19T00:00:00Z',total_yer:'1000',lot_count:'1',lots:[{id:fixtureId(986),sku:'QA-HISTORIC',name_ar:'قياسي',product_name:'منتج اختبار الاستلام',lot_code:'QA-FIX-LOT',expires_on:'2099-12-31',received_quantity:'2',current_quantity:'2',unit_cost_yer:'500',received_cost_yer:'1000'}]});return;
  }
  if(renameProductFixture&&req.method==='PATCH'&&url.pathname==='/rest/v1/catalog_products'){
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);
   assert.equal(url.searchParams.get('id'),'eq.'+initialProductId);
   assert.equal(body.name_ar,'QA تعديل رغم تعذر المخزون');assert.equal('active' in body,false);
   initialCreatedProduct={...initialCreatedProduct,...body};json(res,200,initialCreatedProduct);return;
  }
  if(quickCreateFixture&&url.pathname==='/rest/v1/rpc/overback_save_product_prices'){
   let raw='';for await(const chunk of req)raw+=chunk;
   const body=JSON.parse(raw);
   assert.equal(body.p_product,quickProductId);
   assert.deepEqual(body.p_rows,[{variant_id:quickVariantId,region_id:regionId,price:'7500',expected:null,expected_active:null}]);
   quickPriceCalls++;json(res,200,1);return;
  }
  if(quickCreateFixture&&req.method==='POST'&&url.pathname==='/rest/v1/catalog_products'){
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);
   assert.equal(body.name_ar,'QA مسودة سريعة');assert.equal(body.category_id,qaCategory.id);assert.equal(body.active,false);
   assert.equal(quickProduct,null,'Only one quick draft insert');
   quickProduct={...body,id:quickProductId,archived_at:null,cleanup_eligible:true};json(res,201,quickProduct);return;
  }
  if(quickCreateFixture&&url.pathname==='/rest/v1/rpc/overback_generate_product_options'){
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);
   assert.ok(quickProduct);assert.deepEqual(body,{p_product:quickProductId,p_simple:true,p_rows:[]});
   quickOptionCalls++;json(res,200,1);return;
  }
  if(quickCreateFixture&&req.method==='GET'&&url.pathname==='/rest/v1/catalog_products'&&url.searchParams.get('id')==='eq.'+quickProductId){
   json(res,200,quickProduct?[quickProduct]:[]);return;
  }
  if(quickCreateFixture&&req.method==='GET'&&url.pathname==='/rest/v1/catalog_variants'&&url.searchParams.get('product_id')==='eq.'+quickProductId){
   json(res,200,quickOptionCalls?[{id:quickVariantId,product_id:quickProductId,name_ar:'قياسي',sku:'QA-QUICK',barcode:null,active:true,color_ar:null,size_ar:null,capacity_ar:null,material_ar:null}]:[]);return;
  }
  if(quickCreateFixture&&req.method==='GET'&&['/rest/v1/catalog_prices','/rest/v1/inventory_balances'].includes(url.pathname)&&url.searchParams.get('variant_id')==='in.('+quickVariantId+')'){
   json(res,200,quickPriceCalls&&url.pathname.endsWith('/catalog_prices')?[{variant_id:quickVariantId,region_id:regionId,price_yer:'7500',active:true,pricing_regions:{name_ar:'عدن',active:true}}]:[]);return;
  }
  if(initialCreateFixture&&req.method==='POST'&&url.pathname==='/rest/v1/catalog_products'){
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);
   assert.equal(body.name_ar,'QA أسعار مستقلة');assert.equal(body.category_id,qaCategory.id);assert.equal(body.active,false);
   assert.equal(initialCreatedProduct,null);initialCreatedProduct={...body,id:initialProductId,archived_at:null,cleanup_eligible:true};json(res,201,initialCreatedProduct);return;
  }
  if(initialCreateFixture&&url.pathname==='/rest/v1/rpc/overback_generate_custom_product_options'){
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);
   assert.equal(body.p_product,initialProductId);assert.ok(initialCreatedProduct);assert.deepEqual(body.p_rows,[[{name:'التغليف',value:'صندوق'}],[{name:'التغليف',value:'كيس'}]]);
   initialCreatedVariants=body.p_rows.map((pairs,i)=>({id:initialVariantIds[i],product_id:initialProductId,name_ar:pairs[0].name+': '+pairs[0].value,sku:'QA-INITIAL-'+i,barcode:null,active:true,custom_attributes:pairs,color_ar:null,size_ar:null,capacity_ar:null,material_ar:null})).reverse();
   json(res,200,2);return;
  }
  if(initialCreateFixture&&req.method==='GET'&&url.pathname==='/rest/v1/catalog_products'&&url.searchParams.get('id')==='eq.'+initialProductId){json(res,200,initialCreatedProduct?[initialCreatedProduct]:[]);return;}
  if(initialCreateFixture&&req.method==='GET'&&url.pathname==='/rest/v1/catalog_variants'&&url.searchParams.get('product_id')==='eq.'+initialProductId){json(res,200,initialCreatedVariants);return;}
  if(initialCreateFixture&&url.pathname==='/rest/v1/rpc/overback_save_product_prices'){
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);assert.equal(body.p_product,initialProductId);assert.equal(body.p_rows.length,2);
   const mapped=Object.fromEntries(body.p_rows.map(p=>[p.variant_id,p.price]));assert.deepEqual(mapped,{[initialVariantIds[0]]:'12000',[initialVariantIds[1]]:'13500'});
   assert.ok(body.p_rows.every(p=>p.region_id===regionId&&p.expected===null&&p.expected_active===null));initialSavedPrices=body.p_rows;json(res,200,2);return;
  }
  if(failProductStock&&req.method==='GET'&&url.pathname==='/rest/v1/inventory_balances'
    &&url.searchParams.get('select')==='variant_id,quantity'){
   json(res,503,{message:'QA stock read failed',code:'08006'});return;
  }
  if(initialCreateFixture&&req.method==='GET'&&url.pathname==='/rest/v1/inventory_balances'){
   assert.equal(url.searchParams.get('select'),'variant_id,quantity');
   const scope=url.searchParams.get('variant_id');assert.ok(scope?.startsWith('in.('));
   assert.deepEqual(scope.slice(4,-1).split(',').sort(),[...initialVariantIds].sort());
   json(res,200,[]);return;
  }
  if(initialCreateFixture&&req.method==='GET'&&url.pathname==='/rest/v1/catalog_prices'&&url.searchParams.get('region_id')==='eq.'+regionId){json(res,200,initialSavedPrices.map(p=>({variant_id:p.variant_id,region_id:p.region_id,price_yer:p.price,active:true,catalog_variants:{name_ar:initialCreatedVariants.find(v=>v.id===p.variant_id).name_ar,sku:initialCreatedVariants.find(v=>v.id===p.variant_id).sku,catalog_products:{name_ar:initialCreatedProduct.name_ar}}})));return;}
  if(initialCreateFixture&&req.method==='GET'&&url.pathname==='/rest/v1/catalog_prices'&&url.searchParams.has('variant_id')){json(res,200,initialSavedPrices.map(p=>({variant_id:p.variant_id,region_id:p.region_id,price_yer:p.price,active:true,pricing_regions:{name_ar:'منطقة التسعير التجريبية',active:true}})));return;}
  if(url.pathname==='/rest/v1/rpc/overback_dispatch_queue'){
   let raw='';for await(const chunk of req)raw+=chunk;const args=JSON.parse(raw);
   const row={order_id:preparingId,status:args.p_status,area_name:'عدن',created_at:'2026-12-07T00:00:00Z',courier_id:null,courier_label:null,courier_available:false,lines:[{variant_id:fixtureId(411),product_name:'منتج',variant_name:'صغير',sku:'TEST',quantity:1}]};
   json(res,200,[row,{...row,order_id:fixtureId(412),courier_id:qaCouriers[0].user_id,courier_label:'مندوب نشط',courier_available:true}]);return;
  }
  if(url.pathname==='/rest/v1/rpc/overback_prepare_order'){preparationRequests++;let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.equal(p.p_order,preparingId);assert.equal(p.p_action,'assign');assert.ok(qaCouriers.some(c=>c.user_id===p.p_courier));assignmentRequests++;if(assignmentFailure){json(res,400,{message:'courier_unavailable',code:'22023'});return;}assigned=p.p_courier;json(res,200,'preparing');return;}
  if(url.pathname==='/rest/v1/rpc/overback_account_erasure_preflight'){let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.equal(p.p_actor,qaUser.id);assert.equal(p.p_request,qaDeletion.id);assert.equal(membershipRole,'owner');assert.equal(qaDeletion.state,'reviewing');json(res,200,{request_id:qaDeletion.id,review_only:true,orders:true,holds:true,coupon_history:false,exchange_history:false,reviews:false,support:true,staff_history:false,profile:true,addresses:true,shopping:true,notifications:false,referrals:false,sessions:true});return;}
  if(url.pathname==='/rest/v1/rpc/overback_own_account_sessions'){let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.equal(p.p_actor,qaUser.id);assert.equal(p.p_page,0);json(res,200,[{id:fixtureId(191),current:true,platform:'windows',created_at:'2026-12-08T10:00:00Z',updated_at:null}]);return;}
  if(url.pathname==='/rest/v1/rpc/overback_register_finance_subaccount'){let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.equal(membershipRole,'owner');assert.equal(p.p_identity_key,'account-'+p.p_id.toLowerCase());assert.equal(p.p_label,'QA generated account');assert.equal(p.p_kind,'cash');assert.equal(p.p_currency,'YER');assert.equal(p.p_supplier,null);assert.equal(createdFinanceAccount,null);createdFinanceAccount=p;json(res,200,p.p_id);return;}
  if(url.pathname==='/rest/v1/rpc/overback_inventory_availability'){
   let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.ok(['owner','admin','inventory'].includes(membershipRole));assert.ok(Array.isArray(p.p_ids)&&p.p_ids.length<=50);
   json(res,200,p.p_ids.map(id=>({variant_id:id,physical:'7',reserved:'2',available:'5',expired:'0',stock_value_yer:'1234.000000'})));return;
  }
  if(url.pathname==='/rest/v1/rpc/overback_return_policy_rows'){
   let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.ok(['owner','admin'].includes(membershipRole));assert.equal(p.p_kind,'all');assert.equal(p.p_page,0);
   json(res,200,[{id:fixtureId(197),kind:'category',target:qaCategory.id,target_name:'QA policy category',allowed:true,days:14,refund_delivery:false,updated_at:'2026-12-14T12:00:00Z'}]);return;
  }
  if(url.pathname==='/rest/v1/rpc/overback_store_overview'){
   assert.ok(['owner','admin','accountant'].includes(membershipRole));
   let body='';for await(const chunk of req)body+=chunk;
   const {p_from:from,p_to:to}=JSON.parse(body);
   const rows=['YER','SAR'].map((currency_code,i)=>({
    currency_code,status:'delivered',payment_method:'cash_on_delivery',order_count:'1',gross_order_value:i?'94.25':'5000'
   }));
   json(res,200,{report:{from,to,rows},trend:rows.map(row=>({
    day:to,currency_code:row.currency_code,delivered_gross:row.gross_order_value
   }))});return;
  }
  if(url.pathname==='/rest/v1/rpc/overback_record_delivery'){
   let raw='';for await(const chunk of req)raw+=chunk;
   const p=JSON.parse(raw);assert.equal(membershipRole,'courier');assert.equal(p.p_order,courierFixture.order_id);
   courierWrites.push(p);courierFixture=null;json(res,200,p.p_outcome);return;
  }
  if(url.pathname==='/rest/v1/rpc/overback_review_proofs'){
   assert.ok(['owner','admin','accountant'].includes(membershipRole));
   let raw='';for await(const chunk of req)raw+=chunk;
   const {p_orders}=JSON.parse(raw);proofReads.push(p_orders);
   if(proofState==='missing'){json(res,404,{code:'PGRST202',message:'Unavailable on legacy'});return;}
   json(res,200,Object.fromEntries(p_orders.map(id=>{
    const row=qaTransferRows.find(t=>t.order_id===id);assert.ok(row);
    return [id,{state:proofState,path:row.receipt_path,note:proofState==='original'?null:'أعد رفع صورة واضحة يظهر فيها مرجع التحويل.',
     due_at:proofState==='original'?null:new Date(transferFixtureTime+86400000).toISOString()}];
   })));return;
  }
  if(url.pathname==='/rest/v1/rpc/overback_reject_reviewed_transfer'){
   let raw='';for await(const chunk of req)raw+=chunk;rejectionAttempts.push(JSON.parse(raw));
   json(res,400,{code:'22023',message:'receipt_changed'});return;
  }
  if(url.pathname!=='/rest/v1/rpc/overback_product_lifecycle'&&url.pathname!=='/rest/v1/rpc/overback_staff_application'&&url.pathname!=='/rest/v1/rpc/overback_delete_unused_payment_destination'&&url.pathname!=='/rest/v1/rpc/overback_restore_promotion_draft'&&url.pathname!=='/rest/v1/rpc/overback_set_coupon_live'&&url.pathname!=='/rest/v1/rpc/overback_link_exchange'&&url.pathname!=='/rest/v1/rpc/overback_exchange_rows'&&url.pathname!=='/rest/v1/rpc/overback_account_deletion'&&url.pathname!=='/rest/v1/rpc/overback_manage_store_information'&&url.pathname!=='/rest/v1/rpc/overback_manage_home_product_sections'&&!(reportFixture&&['/rest/v1/rpc/overback_order_operations_report','/rest/v1/rpc/overback_period_finance_report'].includes(url.pathname))&&!(inventoryExportFixture&&['/rest/v1/rpc/overback_inventory_monitor','/rest/v1/rpc/overback_inventory_reconciliation'].includes(url.pathname))&&!(manualFixture&&['/rest/v1/rpc/overback_manual_order_quote','/rest/v1/rpc/overback_place_manual_order','/rest/v1/rpc/overback_place_manual_transfer','/rest/v1/rpc/overback_manual_transfer_destinations','/rest/v1/rpc/overback_manual_receipt_present','/rest/v1/rpc/overback_submit_manual_transfer'].includes(url.pathname))&&!(manualFixture&&url.pathname.startsWith('/storage/v1/object/payment-receipts/'))&&!(req.method==='PATCH'&&['/rest/v1/catalog_products','/rest/v1/inventory_suppliers','/rest/v1/home_banners'].includes(url.pathname)))req.resume();
  if(inventoryExportFixture&&['/rest/v1/rpc/overback_inventory_monitor','/rest/v1/rpc/overback_inventory_reconciliation'].includes(url.pathname)){
   let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.ok(['owner','admin','inventory'].includes(membershipRole));inventoryExportReads++;
   const row={variant_id:variantId,sku:'QA-INV',name_ar:'قياسي',product_name:'=QA inventory'};
   if(url.pathname.endsWith('overback_inventory_monitor')){
    assert.ok([0,2].includes(p.p_page));assert.equal(p.p_days,30);
    if(p.p_action==='low')json(res,200,[{...row,physical_quantity:'2',reorder_quantity:'5'}]);
    else {assert.equal(p.p_action,'expiry');json(res,200,[{...row,lot_id:fixtureId(120),lot_code:'QA-LOT',expires_on:'2026-12-29',physical_quantity:'2'}]);}
   }else{assert.equal(p.p_page,0);assert.equal(p.p_only_differences,true);json(res,200,[{...row,balance_quantity:'2',lot_quantity:'3',movement_quantity:'2',lot_difference:'-1',movement_difference:'0'}]);}
   return;
  }
  if(reportFixture&&['/rest/v1/rpc/overback_order_operations_report','/rest/v1/rpc/overback_period_finance_report'].includes(url.pathname)){
   let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.ok(['owner','admin','accountant'].includes(membershipRole));if(p.p_from==='2024-01-01'){
    assert.equal(p.p_to,'2024-12-31');assert.ok(url.pathname.endsWith('overback_period_finance_report'));
   }else{assert.equal(p.p_from,'2026-12-01');assert.equal(p.p_to,'2026-12-07');}reportReads++;
   if(url.pathname.endsWith('overback_order_operations_report'))json(res,200,{from:p.p_from,to:p.p_to,rows:[{currency_code:'YER',status:'delivered',payment_method:'cash_on_delivery',order_count:'2',gross_order_value:'5000'},{currency_code:duplicateGroup?'YER':'SAR',status:'delivered',payment_method:duplicateGroup?'cash_on_delivery':'manual_transfer',order_count:'1',gross_order_value:'94.25'}]});
   else json(res,200,{from:p.p_from,to:p.p_to,currency:'YER',journal_count:'1',balanced:!reportUnbalanced,accounts:[{code:'1000',name_ar:'=QA formula',class:'asset',debit_yer:'5000.123456',credit_yer:'0',balance_yer:'5000.123456'},{code:'4000',name_ar:'إيرادات الاختبار',class:'revenue',debit_yer:'0',credit_yer:reportUnbalanced?'5000':'5000.123456',balance_yer:reportUnbalanced?'-5000':'-5000.123456'}]});return;
  }
  if(manualFixture&&url.pathname==='/rest/v1/rpc/overback_manual_transfer_destinations'){let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.equal(p.p_region,regionId);assert.equal(p.p_currency,'YER');json(res,200,[{...qaPayment,active:true,logo_path:null}]);return;}
  if(manualFixture&&url.pathname==='/rest/v1/rpc/overback_place_manual_transfer'){let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.equal(p.p_id,manualQuote.address_id);assert.equal(p.p_destination,qaPayment.id);assert.equal(p.p_source,'phone');assert.deepEqual(p.p_quote,manualQuote);assert.equal(manualTransfer,null);manualTransfer=p;json(res,200,p.p_id);return;}
  if(manualFixture&&url.pathname==='/rest/v1/rpc/overback_manual_receipt_present'){let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.equal(p.p_order,manualTransfer?.p_id);json(res,200,manualProof);return;}
  if(manualFixture&&url.pathname.startsWith('/storage/v1/object/payment-receipts/')){assert.equal(url.pathname,'/storage/v1/object/payment-receipts/'+manualTransfer.p_id+'/receipt');assert.equal(manualProof,false);const chunks=[];for await(const chunk of req)chunks.push(chunk);assert.ok(Buffer.concat(chunks).includes(Buffer.from([137,80,78,71,13,10,26,10])));manualUploads++;manualProof=true;json(res,200,{Key:'payment-receipts/'+manualTransfer.p_id+'/receipt'});return;}
  if(manualFixture&&url.pathname==='/rest/v1/rpc/overback_submit_manual_transfer'){let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.equal(p.p_order,manualTransfer.p_id);assert.equal(p.p_reference,'QA-TRANSFER-1');assert.equal(manualProof,true);manualSubmits++;json(res,200,'submitted');return;}
  if(manualFixture&&url.pathname==='/rest/v1/rpc/overback_pos_cash_options'){json(res,200,{enabled:true,accounts:[{id:fixtureId(110),label:'QA cash',currency_code:'YER'}]});return;}
  if(manualFixture&&url.pathname==='/rest/v1/delivery_areas'){json(res,200,[{id:fixtureId(34),name_ar:'حي الطلب اليدوي',region_id:regionId}]);return;}
  if(manualFixture&&url.pathname==='/rest/v1/catalog_offers'){assert.equal(url.searchParams.get('region_id'),'eq.'+regionId);assert.equal(url.searchParams.get('currency_code'),'eq.YER');json(res,200,[{variant_id:variantId,product_name:'QA manual product',variant_name:'قياسي',display_price:'1000',in_stock:true}]);return;}
  if(manualFixture&&url.pathname==='/rest/v1/rpc/overback_manual_order_quote'){let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.equal(p.p_area,fixtureId(34));assert.equal(p.p_currency,'YER');assert.deepEqual(p.p_lines,[{variant_id:variantId,quantity:1}]);manualQuote={...qaOrders[0].quote,address_id:p.p_id,lines:[{variant_id:variantId,quantity:1,unit_yer:'1000',unit_display:'1000'}],products_yer:'1000',products_display:'1000',total_yer:'1500',total_display:'1500'};json(res,200,manualQuote);return;}
  if(manualFixture&&url.pathname==='/rest/v1/rpc/overback_place_manual_order'){let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.equal(p.p_id,manualQuote.address_id);assert.equal(p.p_source,'whatsapp');assert.equal(p.p_recipient,'QA manual recipient');assert.equal(p.p_phone,'777222333');assert.deepEqual(p.p_quote,manualQuote);manualAttempts++;if(!manualSaved){manualSaved=p;json(res,503,{code:'QA_LOST_REPLY',message:'isolated simulated lost response'});}else{assert.deepEqual(p,manualSaved);json(res,200,p.p_id);}return;}
  if(manualFixture&&url.pathname==='/rest/v1/customer_orders'&&url.searchParams.get('select')==='id,source'){json(res,200,manualSaved&&url.searchParams.get('id')==='eq.'+manualSaved.p_id?[{id:manualSaved.p_id,source:'whatsapp'}]:[]);return;}
  if(url.pathname==='/rest/v1/rpc/overback_manage_home_product_sections'){let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.equal(p.p_actor,qaUser.id);assert.equal(membershipRole,'owner');if(p.p_action!=='list'){assert.equal(p.p_slot,1);assert.equal(p.p_expected,qaShelf?.revision??null);shelfWrites++;if(p.p_action==='save'){assert.equal(p.p_data.category_id,qaCategory.id);qaShelf={...p.p_data,id:fixtureId(101),slot:1,revision:fixtureId(102+shelfWrites)};}else{assert.equal(p.p_action,'remove');assert.equal(qaShelf.active,false);qaShelf=null;}}json(res,200,qaShelf?[qaShelf]:[]);return;}
  if(url.pathname==='/rest/v1/rpc/overback_manage_store_information'){let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.equal(p.p_actor,qaUser.id);assert.equal(membershipRole,'owner');if(p.p_action!=='list'){assert.equal(p.p_slug,'privacy');assert.equal(p.p_draft,qaInformation?.draft_revision??null);assert.equal(p.p_public,qaInformation?.published_revision??null);informationWrites++;if(p.p_action==='save'){qaInformation={slug:'privacy',draft_revision:fixtureId(95),title:p.p_title,body:p.p_body,updated_at:'2026-12-08T00:00:00Z',published_revision:null,published_at:null};}else if(p.p_action==='publish'){qaInformation.published_revision=qaInformation.draft_revision;qaInformation.published_at='2026-12-08T00:00:00Z';}else if(p.p_action==='unpublish'){qaInformation.published_revision=null;qaInformation.published_at=null;}}json(res,200,qaInformation?[qaInformation]:[]);return;}
  if(url.pathname==='/rest/v1/rpc/overback_account_deletion'){let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.equal(p.p_expected_actor,qaUser.id);assert.equal(membershipRole,'owner');if(p.p_action==='list'){json(res,200,[qaDeletion]);return;}assert.equal(p.p_action,'review');assert.equal(p.p_request,qaDeletion.id);deletionReviews++;qaDeletion.state='reviewing';json(res,200,{state:'reviewing'});return;}
  if(url.pathname==='/rest/v1/rpc/overback_exchange_rows'){let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.equal(p.p_actor,qaUser.id);assert.equal(p.p_staff,true);json(res,200,[qaExchange]);return;}
  if(url.pathname==='/rest/v1/rpc/overback_link_exchange'){let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.equal(p.p_return,qaExchange.return_id);exchangeLinkCalls++;if(p.p_replacement!==fixtureId(92)){json(res,400,{message:'exchange_replacement_ineligible',code:'22023'});return;}qaExchange.replacement_order_id=p.p_replacement;qaExchange.status='completed';json(res,200,true);return;}
  if(req.method==='GET'&&url.pathname==='/rest/v1/customer_orders'){const q=url.searchParams;orderQueries.push(Object.fromEntries(q));
   if(legacyOrders&&q.has('overback_can_confirm')){json(res,400,{code:'42703',message:'missing computed field'});return;}
   let rows=qaOrders.slice();if(/^id,status,created_at(?:,order_number)?$/.test(q.get('select')??'')){const fields=q.get('select').split(',');json(res,200,rows.slice().sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id)).slice(0,Number(q.get('limit')??'0')).map(row=>Object.fromEntries(fields.filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]]))));return;}for(const [key,field] of [['address_snapshot->>recipient','recipient'],['address_snapshot->>phone','phone']]){const term=q.get(key);if(term)rows=rows.filter(o=>o.address_snapshot[field].includes(term.replace(/^ilike\./,'').replace(/[%*]/g,'')));}const status=q.get('status');if(status)rows=rows.filter(o=>o.status===status.slice(3));const customer=q.get('customer_id');if(customer)rows=rows.filter(o=>o.customer_id===customer.slice(3));const ids=q.getAll('id');for(const id of ids){if(id.startsWith('eq.'))rows=rows.filter(o=>o.id===id.slice(3));if(id.startsWith('gte.'))rows=rows.filter(o=>o.id>=id.slice(4));if(id.startsWith('lte.'))rows=rows.filter(o=>o.id<=id.slice(4));}json(res,200,rows);return;}
  if(url.pathname==='/rest/v1/rpc/overback_list_couriers'){if(courierLookupFailure){json(res,503,{message:'QA courier lookup unavailable'});return;}json(res,200,qaCouriers);return;}
  if(url.pathname==='/rest/v1/delivery_assignments'){json(res,200,assigned?[{order_id:preparingId,courier_id:assigned,assigned_at:'2026-12-07T00:00:00Z'}]:[]);return;}
  if(['/rest/v1/rpc/overback_opening_preview','/rest/v1/rpc/overback_accounting_readiness'].includes(url.pathname)){readinessRequests++;if(openingFixture){json(res,200,url.pathname.endsWith('opening_preview')?{currency:'YER',inventory_value_yer:'0',inventory_rows:'0',purchase_receipt_count:'0',journal_count:'0',subaccount_count:'1',opening_posted:false}:{enabled:false,ready:false,opening_proposal_id:null,blockers:[]});return;}json(res,400,{message:'Intentional QA unavailable'});return;}
  if(url.pathname==='/rest/v1/rpc/overback_opening_proposals'){json(res,200,[]);return;}
  if(url.pathname==='/rest/v1/rpc/overback_finance_subaccounts'){financeAccountRequests++;if(url.pathname===heldModule){moduleRequests++;await moduleGate;}json(res,200,[{id:fixtureId(71),kind:'cash',label:'صندوق الاختبار',identity_key:'qa-cash',currency_code:'YER',supplier_id:null,control_code:'1100',created_at:'2026-12-07T00:00:00Z'}]);return;}
  if(['/rest/v1/rpc/overback_support_ticket_page','/rest/v1/rpc/overback_review_moderation_page','/rest/v1/rpc/overback_review_moderation_page_v2'].includes(url.pathname)){moduleRequests++;if(url.pathname===heldModule)await moduleGate;json(res,200,[]);return;}
  if(url.pathname==='/rest/v1/rpc/overback_customer_return_queue'){json(res,200,inspectFixture?[partialFixture]:[]);return;}
  if(url.pathname==='/rest/v1/rpc/overback_partial_return_details'){
   let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);
   assert.deepEqual(p.p_ids,[partialFixture.id]);
   const lots=[1,2,3].map(i=>({lot_id:fixtureId(490+i),variant_id:variantId,lot_code:'QA-'+i,quantity:i===1?2:1,expired:i===3}));
   json(res,200,[{id:partialFixture.id,lines:[{variant_id:variantId,quantity:2,product_name:'منتج الاختبار',variant_name:'قياسي'}],lots:membershipRole==='inventory'?lots:[]}]);return;
  }
  if(url.pathname==='/rest/v1/rpc/overback_inspect_partial_return'){
   let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.equal(membershipRole,'inventory');
   assert.deepEqual(p,{p_id:partialFixture.id,p_lots:[{lot_id:fixtureId(491),quantity:1}],p_note:'QA mixed'});
   inspectionWrites++;partialFixture.status='received';json(res,200,'received');return;
  }
  if(url.pathname==='/auth/v1/user'){json(res,200,qaUser);return;}
  if(url.pathname==='/rest/v1/staff_memberships'){userRequests++;if(holdUser)await userGate;json(res,200,membershipRole?[{role:membershipRole,active:true}]:[]);return;}
  if(url.pathname==='/rest/v1/rpc/overback_staff_application'){let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw||'{}');if(p.p_action==='list'){json(res,200,applicationState==='pending'?[{user_id:'507eb380-0000-4000-8000-000000000099',full_name:'QA applicant',phone:'777123456',email:'applicant@example.invalid',created_at:'2026-12-07T00:00:00Z',status:'pending'}]:[]);return;}if(p.p_action==='approve'||p.p_action==='reject'){decisionRequests++;await new Promise(resolve=>{releaseDecision=resolve});applicationState=p.p_action==='approve'?'approved':'rejected';json(res,200,{state:applicationState});return;}if(p.p_action==='submit'&&!membershipRole&&applicationState==='none'){applicationSubmissions++;applicationState='pending';}json(res,200,{state:membershipRole?'active':applicationState});return;}
  if(url.pathname==='/rest/v1/rpc/overback_courier_queue'||url.pathname==='/rest/v1/rpc/overback_courier_workspace_queue'){courierRequests++;if(holdCourier)await courierGate;json(res,200,courierFixture?[courierFixture]:[]);return;}
  if(url.pathname==='/rest/v1/rpc/overback_courier_workspace_summary'){json(res,200,{tasks:courierFixture?'1':'0',delivered:'0',custody:[]});return;}
  if(url.pathname==='/rest/v1/rpc/overback_referral_summary'){referralSummaryCalls++;json(res,200,{codes:9,claims:5,delivered_customers:3});return;}
  if(groupFixture&&req.method==='GET'&&url.pathname==='/rest/v1/catalog_variants'){
   groupLookupReads++;const q=url.searchParams;
   if(q.has('id')){const ids=q.get('id').slice(4,-1).split(',');json(res,200,groupOptions.filter(v=>ids.includes(v.id)));return;}
   assert.equal(q.get('active'),'eq.true');assert.equal(q.get('catalog_products.active'),'eq.true');assert.equal(q.get('catalog_products.catalog_categories.active'),'eq.true');assert.equal(q.get('limit'),'31');json(res,200,groupOptions);return;
  }
  if(groupFixture&&req.method==='PATCH'&&url.pathname==='/rest/v1/promotion_campaigns'){
   let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.equal(membershipRole,'owner');assert.equal(url.searchParams.get('id'),'eq.'+qaCampaign.id);assert.ok(Array.isArray(p.group_requirements));groupWrites++;Object.assign(qaCampaign,p,{preview_enabled:false,preview_approved_by:null,preview_approved_at:null});json(res,200,{id:qaCampaign.id});return;
  }
  if(req.method==='GET'&&url.pathname==='/rest/v1/promotion_campaigns'){if(url.pathname===heldModule){moduleRequests++;await moduleGate;}const state=url.searchParams.get('archived');json(res,200,!state||state==='eq.'+qaCampaign.archived?[qaCampaign]:[]);return;}
  if(url.pathname==='/rest/v1/rpc/overback_coupon_live_ids'){json(res,200,couponLive?[qaCampaign.id]:[]);return;}
  if(url.pathname==='/rest/v1/rpc/overback_set_coupon_live'){let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.equal(membershipRole,'owner');assert.equal(p.p_campaign,qaCampaign.id);assert.deepEqual(p.p_expected,qaCampaign);assert.equal(qaCampaign.preview_enabled,true);assert.equal(p.p_enabled,!couponLive);couponLiveWrites++;couponLive=p.p_enabled;json(res,200,couponLive);return;}
  if(url.pathname==='/rest/v1/rpc/overback_restore_promotion_draft'){let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.equal(p.p_campaign,qaCampaign.id);assert.deepEqual(p.p_expected,qaCampaign);restoreCalls++;qaCampaign.archived=false;json(res,200,'restored');return;}
  if(url.pathname==='/rest/v1/rpc/overback_finance_destination_links'){json(res,200,destinationDeleted?[]:[{id:qaPayment.id,kind:qaPayment.kind,provider:qaPayment.provider,account_suffix:'LLET',currency_code:qaPayment.currency_code,region_name:null,active:qaPayment.active,subaccount_id:qaPaymentAccountState?fixtureId(500):null,account_label:qaPaymentAccountState?'حساب تجريبي':null,account_state:qaPaymentAccountState}]);return;}
  if(req.method==='GET'&&url.pathname==='/rest/v1/order_transfers'&&url.searchParams.get('select')==='receipt_path'){
   assert.ok(['owner','admin','accountant'].includes(membershipRole));receiptVersionReads++;
   const row=qaTransferRows.find(t=>'eq.'+t.order_id===url.searchParams.get('order_id'));
   const result=row?{receipt_path:row.receipt_path}:null;
   json(res,200,req.headers.accept?.includes('vnd.pgrst.object')?result:result?[result]:[]);return;
  }
  if(url.pathname==='/rest/v1/rpc/overback_verify_transfer_with_hash'){receiptVerifyCalls++;json(res,400,{message:'QA unexpected verification'});return;}
  if(url.pathname==='/rest/v1/rpc/overback_failed_prepaid_queue'){
   refundReads++;assert.ok(['owner','accountant','admin'].includes(membershipRole));
   let raw='';for await(const chunk of req)raw+=chunk;
   json(res,200,JSON.parse(raw).p_page===1?[refundFixture]:[]);return;
  }
  if(url.pathname==='/rest/v1/rpc/overback_refund_failed_prepaid'){
   let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);
   assert.equal(membershipRole,'accountant');
   assert.deepEqual(p,{p_order:refundFixture.order_id,p_account:refundFixture.account_id,p_reference:'QA-REF-291',p_note:'QA confirmed'});
   refundWrites++;refundFixture.status='refunded';refundFixture.reference=p.p_reference;json(res,200,'refunded');return;
  }
  if(req.method==='GET'&&url.pathname==='/rest/v1/order_transfers'&&url.searchParams.get('select')?.includes('submitted_at')){
   assert.ok(['owner','admin','accountant'].includes(membershipRole));const q=url.searchParams;transferQueueReads.push(Object.fromEntries(q));
   let rows=qaTransferRows.slice();if(q.has('status'))rows=rows.filter(t=>'eq.'+t.status===q.get('status'));if(q.has('order_id'))rows=rows.filter(t=>'eq.'+t.order_id===q.get('order_id'));
   if(q.has('submitted_at')){assert.equal(q.get('status'),'eq.submitted');const cutoff=Date.parse(q.get('submitted_at').slice(3));assert.ok(Math.abs(cutoff-(Date.now()-86400000))<120000);rows=rows.filter(t=>Date.parse(t.submitted_at)<cutoff);}
   if(q.get('order')?.startsWith('submitted_at.asc'))rows.sort((a,b)=>Date.parse(a.submitted_at)-Date.parse(b.submitted_at));
   json(res,200,rows);return;
  }
  if(req.method==='GET'&&url.pathname==='/rest/v1/payment_destinations'){json(res,200,destinationDeleted?[]:[qaPayment]);return;}
  if(url.pathname==='/rest/v1/rpc/overback_delete_unused_payment_destination'){let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.equal(p.p_destination,qaPayment.id);deleteCalls++;if(deleteBlocked){json(res,200,'referenced');return;}destinationDeleted=true;json(res,200,'deleted');return;}
  if(rateFixture&&req.method==='GET'&&url.pathname==='/rest/v1/pricing_regions'){json(res,200,[{id:regionId,name_ar:'منطقة الصرف التجريبية',active:true}]);return;}
  if(rateFixture&&req.method==='GET'&&url.pathname==='/rest/v1/current_exchange_rates'){
   assert.equal(url.searchParams.get('select'),'region_id,currency_code,yer_per_unit:yer_per_unit::text,rate_id,effective_at');
   json(res,200,[qaRate]);return;
  }
  if(rateFixture&&req.method==='PATCH'&&url.pathname==='/rest/v1/current_exchange_rates'){
   assert.equal(membershipRole,'owner');assert.equal(url.searchParams.get('region_id'),'eq.'+regionId);assert.equal(url.searchParams.get('currency_code'),'eq.SAR');
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);
   assert.deepEqual(body,{yer_per_unit:'123456789012345.12345679'});rateAttempts++;
   if(url.searchParams.get('rate_id')!=='eq.'+qaRate.rate_id){assert.equal(url.searchParams.get('rate_id'),'eq.'+fixtureId(177));json(res,200,null);return;}
   rateWrites++;qaRate={...qaRate,yer_per_unit:body.yer_per_unit,rate_id:fixtureId(179)};json(res,200,qaRate);return;
  }
  if(req.method==='GET'&&url.pathname==='/rest/v1/pricing_regions'){promotionRegionReads++;json(res,200,manualFixture?[{id:regionId,name_ar:'منطقة الطلب اليدوي',active:true}]:lifecycleFixture?[{id:regionId,name_ar:'منطقة التسعير التجريبية',active:true}]:[]);return;}
  if(req.method==='GET'&&url.pathname==='/rest/v1/currencies'){json(res,200,[{code:'YER',name_ar:'ريال يمني'}]);return;}
  if(req.method==='GET'&&url.pathname==='/rest/v1/catalog_products'){catalogRequests++;if(holdCatalog)await catalogGate;const archive=url.searchParams.get('archived_at'),ids=url.searchParams.get('id'),active=url.searchParams.get('active'),term=url.searchParams.get('name_ar'),or=url.searchParams.get('or');const matchesName=!term||qaProduct.name_ar.includes(term.replace(/^ilike\./,'').replace(/[%*]/g,''));const matchesOr=!or||or.includes(qaProduct.id);json(res,200,lifecycleFixture&&matchesName&&matchesOr&&(!ids||ids==='eq.'+qaProduct.id||ids==='in.('+qaProduct.id+')')&&(!active||active==='eq.'+qaProduct.active)&&(!archive||archive==='is.null'&&!qaProduct.archived_at||archive==='not.is.null'&&qaProduct.archived_at)?[qaProduct]:[]);return;}
  if(lifecycleFixture&&url.pathname==='/rest/v1/rpc/overback_product_lifecycle'){let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw);assert.equal(p.p_id,qaProduct.id);assert.equal(p.p_expected_active,qaProduct.active);assert.equal(p.p_expected_archive,qaProduct.archived_at);const actions={publish:'published',unpublish:'unpublished',archive:'archived',restore:'restored'};assert.ok(actions[p.p_action]);qaProduct.active=p.p_action==='publish';qaProduct.archived_at=p.p_action==='archive'?'2026-12-13T08:00:00+00:00':null;visibilityChanges++;json(res,200,actions[p.p_action]);return;}
  if(lifecycleFixture&&req.method==='PATCH'&&url.pathname==='/rest/v1/catalog_products'){let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);if(url.searchParams.get('id')!=='eq.'+qaProduct.id||url.searchParams.get('active')!=='eq.'+qaProduct.active||Object.keys(body).length!==1||body.active!==!qaProduct.active){json(res,400,{message:'visibility request mismatch'});return;}qaProduct.active=body.active;visibilityChanges++;json(res,200,{id:qaProduct.id});return;}
  if(receiptSearchFixture&&req.method==='GET'&&['/rest/v1/catalog_variants','/rest/v1/inventory_suppliers'].includes(url.pathname)&&!url.searchParams.has('id')){
   const q=url.searchParams;receiptSearchReads.push({path:url.pathname,query:Object.fromEntries(q)});
   const offset=Number(q.get('offset')??0);assert.equal(q.get('limit'),'31');
   if(url.pathname.endsWith('inventory_suppliers')){assert.equal(q.get('active'),'eq.true');json(res,200,[{id:qaSupplier.id,name_ar:qaSupplier.name_ar}]);return;}
   if(q.get('barcode')){assert.equal(q.get('barcode'),'eq.00123');json(res,200,[{id:variantId,name_ar:'متغير قديم',sku:'QA-HISTORIC',barcode:'00123',catalog_products:{name_ar:'منتج خارج أول ألف'}}]);return;}
   assert.equal(q.get('catalog_products.name_ar'),'ilike.%منتج%');
   json(res,200,Array.from({length:offset===0?31:1},(_,i)=>({id:fixtureId(200+offset+i),name_ar:'متغير '+(offset+i),sku:'QA-'+(offset+i),barcode:null,catalog_products:{name_ar:'منتج'}})));return;
  }
  if(stockMovementFixture&&req.method==='GET'&&url.pathname==='/rest/v1/inventory_movements'){
   stockMovementReads++;const q=url.searchParams;
   assert.equal(q.get('kind'),'eq.damage');assert.deepEqual(q.getAll('created_at'),['gte.2026-12-07T21:00:00.000Z','lt.2026-12-08T21:00:00.000Z']);
   assert.match(q.get('select'),/value_delta_yer::text/);assert.equal(q.get('order'),'created_at.desc,id.desc');
   assert.equal(q.get('limit'),'51');
   json(res,200,[{id:'9007199254740993',kind:'damage',quantity_delta:'-2',value_delta_yer:'-9007199254740993.000001',reason:'=QA()',created_at:'2026-12-08T12:00:00Z',catalog_variants:{sku:'QA-HISTORIC',name_ar:'متغير تجريبي',catalog_products:{name_ar:'منتج حركة'}},inventory_lots:{lot_code:'QA-LOT'}}]);return;
  }
  if(inventoryLookupFixture&&req.method==='GET'&&['/rest/v1/inventory_balances','/rest/v1/inventory_lots','/rest/v1/purchase_receipts','/rest/v1/catalog_variants','/rest/v1/inventory_suppliers'].includes(url.pathname)){
   const q=url.searchParams;inventoryLookupReads.push({path:url.pathname,id:q.get('id'),variant:q.get('variant_id'),limit:q.get('limit'),order:q.get('order'),received:q.getAll('received_at'),supplier:q.get('supplier_id')});
   if(url.pathname.endsWith('catalog_variants')&&q.get('id')?.startsWith('eq.')){assert.equal(q.get('select'),'id,name_ar,sku,catalog_products!inner(name_ar)');json(res,200,q.get('id')==='eq.'+variantId?[{id:variantId,name_ar:'متغير قديم',sku:'QA-HISTORIC',catalog_products:{name_ar:'منتج خارج أول ألف'}}]:[]);return;}
   if(url.pathname.endsWith('inventory_balances')){json(res,200,inventoryLookupEmpty?[]:[{variant_id:variantId,quantity:7,stock_value_yer:'1234',updated_at:'2026-12-08T00:00:00Z'}]);return;}
   if(url.pathname.endsWith('inventory_lots')){json(res,200,[{id:fixtureId(131),variant_id:variantId,lot_code:'QA-LOT',quantity:28,expires_on:null,received_at:'2026-12-08T00:00:00Z'}]);return;}
   if(url.pathname.endsWith('purchase_receipts')){json(res,200,[{id:fixtureId(130),supplier_id:qaSupplier.id,supplier_reference:'QA-RECEIPT',total_yer:'1234',received_at:'2026-12-08T00:00:00Z'}]);return;}
   if(url.pathname.endsWith('catalog_variants')){assert.equal(q.get('id'),'in.('+variantId+')');assert.equal(q.get('limit'),null);json(res,200,[{id:variantId,name_ar:'متغير قديم',sku:'QA-HISTORIC',product_id:qaProduct.id,catalog_products:{name_ar:'منتج خارج أول ألف'}}]);return;}
   if(q.get('id')==='eq.'+qaSupplier.id){json(res,200,[qaSupplier]);return;}
   assert.equal(q.get('id'),'in.('+qaSupplier.id+')');assert.equal(q.get('limit'),null);json(res,200,[{...qaSupplier,active:false}]);return;
  }
  if(lifecycleFixture&&req.method==='GET'&&url.pathname==='/rest/v1/catalog_variants'&&url.searchParams.get('select')==='id,product_id'){
   const q=url.searchParams;assert.equal(q.get('limit'),'1');assert.ok(q.has('sku')!==q.has('barcode'));catalogCodeReads.push(Object.fromEntries(q));
   json(res,200,q.get('sku')==='eq.QA-HISTORIC'||q.get('barcode')==='eq.00123'?[{id:variantId,product_id:qaProduct.id}]:[]);return;
  }
  if(lifecycleFixture&&req.method==='GET'&&url.pathname==='/rest/v1/catalog_variants'){assert.equal(url.searchParams.get('select'),'*');assert.equal(url.searchParams.get('order'),'id.asc');assert.ok((url.searchParams.get('offset')==='0'&&['51','21'].includes(url.searchParams.get('limit')))||['0-50','0-20'].includes(req.headers.range),'bounded catalog variant list');json(res,200,[]);return;}
  if(lifecycleFixture&&req.method==='GET'&&['/rest/v1/inventory_suppliers','/rest/v1/home_banners'].includes(url.pathname)){const row=url.pathname.endsWith('inventory_suppliers')?qaSupplier:qaBanner;const active=url.searchParams.get('active');const term=url.searchParams.get('name_ar');json(res,200,(!active||active==='eq.'+row.active)&&(!term||('name_ar' in row&&row.name_ar.includes(term.replace(/^ilike\./,'').replace(/[%*]/g,''))))?[row]:[]);return;}
  if(lifecycleFixture&&req.method==='PATCH'&&['/rest/v1/inventory_suppliers','/rest/v1/home_banners'].includes(url.pathname)){const supplier=url.pathname.endsWith('inventory_suppliers'),row=supplier?qaSupplier:qaBanner;let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);if(url.searchParams.get('id')!=='eq.'+row.id||url.searchParams.get('active')!=='eq.'+row.active||Object.keys(body).length!==1||body.active!==!row.active){json(res,400,{message:'state request mismatch'});return;}row.active=body.active;if(supplier)supplierChanges++;else bannerChanges++;json(res,200,{id:row.id});return;}
  if(lifecycleFixture&&url.pathname==='/rest/v1/rpc/overback_staff_manage'){json(res,200,{members:[{user_id:qaUser.id,email:qaUser.email,role:'owner',active:true,created_at:qaUser.created_at},qaStaff],audit:[]});return;}
  if(categoryFixture&&req.method==='GET'&&url.pathname==='/rest/v1/catalog_categories'){
   const active=url.searchParams.get('active'),id=url.searchParams.get('id');json(res,200,categoryRows.filter(c=>(!active||active==='eq.'+c.active)&&(!id||id==='eq.'+c.id)).sort((a,b)=>a.sort_order-b.sort_order));return;
  }
  if(categoryFixture&&url.pathname==='/rest/v1/rpc/overback_category_summary'){
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);assert.ok(body.p_ids.every(id=>categoryRows.some(c=>c.id===id)));
   json(res,200,categoryRows.filter(c=>body.p_ids.includes(c.id)).map(c=>({id:c.id,product_count:c.id===fixtureId(174)?2:0,active_count:0,has_dependencies:c.id===fixtureId(174)})));return;
  }
  if(categoryFixture&&url.pathname==='/rest/v1/rpc/overback_reorder_categories'){
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);
   assert.deepEqual(body.p_expected,[fixtureId(174),fixtureId(175),fixtureId(176)]);assert.deepEqual(body.p_order,[fixtureId(175),fixtureId(174),fixtureId(176)]);
   categoryRows=body.p_order.map((id,i)=>({...categoryRows.find(c=>c.id===id),sort_order:(i+1)*10}));categoryReorders++;json(res,200,categoryRows.length);return;
  }
  if(categoryFixture&&url.pathname==='/rest/v1/rpc/overback_delete_unused_category'){
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);
   assert.deepEqual(body,{p_id:fixtureId(175),p_expected_name:'تصنيف فارغ',p_expected_order:10});categoryRows=categoryRows.filter(c=>c.id!==body.p_id);categoryDeletes++;json(res,200,'deleted');return;
  }
  if(req.method==='GET'&&url.pathname==='/rest/v1/catalog_categories'){json(res,200,lifecycleFixture||shelfFixture?[qaCategory]:[]);return;}
  if(req.method==='HEAD'&&['/rest/v1/catalog_products','/rest/v1/catalog_categories','/rest/v1/inventory_balances','/rest/v1/inventory_suppliers','/rest/v1/customer_orders'].includes(url.pathname)){
   metricRequests++;if(url.pathname==='/rest/v1/catalog_products'&&url.searchParams.has('archived_at'))catalogMetricRequests++;if(holdMetrics)await metricsGate;
   if(lifecycleFixture&&url.pathname.endsWith('catalog_products')&&url.searchParams.has('archived_at')){
    const archive=url.searchParams.get('archived_at'),active=url.searchParams.get('active');const count=Number((archive==='is.null'?!qaProduct.archived_at:!!qaProduct.archived_at)&&(!active||active==='eq.'+qaProduct.active));res.writeHead(200,{'Content-Range':'*/'+count,'Content-Type':'application/json'});res.end();return;
   }
   res.writeHead(200,{'Content-Range':'0-0/7','Content-Type':'application/json'});res.end();return;
  }
  json(res,404,{message:'Unimplemented loopback QA endpoint'});
 }else{
  req.resume();res.writeHead(401,{'Content-Type':'application/json'});res.end(JSON.stringify({code:'session_not_found',msg:'Local test: no session'}));
 }
});
const listen=server=>new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
await listen(auth);
const reservation=createServer();await listen(reservation);const port=reservation.address().port;
await new Promise(resolve=>reservation.close(resolve));
const base='http://127.0.0.1:'+port;
const env={...process.env,NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:'+auth.address().port,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_local_qa_only',OVERBACK_EMAIL_OTP_ENABLED:'false',OVERBACK_PRODUCT_LIFECYCLE_ENABLED:'true',OVERBACK_CATEGORY_MANAGEMENT_ENABLED:'true',OVERBACK_PRODUCT_OPTION_BUILDER_ENABLED:'true',OVERBACK_CUSTOM_OPTIONS_ENABLED:'true',OVERBACK_CATALOG_IMPORT_ENABLED:'true',OVERBACK_PRODUCT_PRICE_MATRIX_ENABLED:'true',OVERBACK_BULK_PRICES_ENABLED:'true',OVERBACK_SESSION_LIST_ENABLED:'true',OVERBACK_ERASURE_PREFLIGHT_ENABLED:'true',OVERBACK_STAFF_APPLICATIONS_ENABLED:'true',OVERBACK_COURIER_WORKSPACE_ENABLED:'true',OVERBACK_DISPATCH_TEST_ENABLED:'true',OVERBACK_PAYMENT_LOGOS_ENABLED:'true',OVERBACK_RECEIPT_HASH_ENABLED:'true',OVERBACK_TRANSFER_CORRECTION_ENABLED:'true',OVERBACK_PAYMENT_DESTINATION_DELETE_ENABLED:'true',OVERBACK_SPECIALIST_ROLES_ENABLED:'true',OVERBACK_PROMOTIONS_DRAFTS_ENABLED:'true',OVERBACK_PROMOTION_RESTORE_ENABLED:'true',OVERBACK_GROUP_COUPONS_ENABLED:'true',OVERBACK_AUTOMATIC_COUPONS_ENABLED:'true',OVERBACK_LIVE_COUPONS_ENABLED:'true',OVERBACK_REFERRALS_ENABLED:'true',OVERBACK_FAILED_PREPAID_REFUNDS_ENABLED:'true',OVERBACK_RETURNS_ENABLED:'true',OVERBACK_WORKSPACE_CONTRACTS_ENABLED:'true',OVERBACK_EXCHANGES_ENABLED:'true',OVERBACK_ACCOUNT_DELETION_REQUESTS_ENABLED:'true',OVERBACK_STORE_INFORMATION_ENABLED:'true',OVERBACK_HOME_SECTIONS_ENABLED:'true',OVERBACK_POS_ENABLED:'true',OVERBACK_MANUAL_ORDERS_ENABLED:'true',OVERBACK_MANUAL_TRANSFERS_ENABLED:'true',OVERBACK_REPORTS_ENABLED:'true',OVERBACK_INVENTORY_ALERTS_ENABLED:alertsOffReceiptOnly?'false':'true',OVERBACK_PURCHASE_PLANS_ENABLED:'true',OVERBACK_INVENTORY_RECONCILIATION_ENABLED:'true',OVERBACK_PARTIAL_RETURNS_ENABLED:'true',OVERBACK_SUPPORT_ENABLED:'true',OVERBACK_REVIEWS_ENABLED:'true',OVERBACK_REVIEW_CONTROLS_ENABLED:'true',OVERBACK_FINANCE_SETUP_ENABLED:'true',OVERBACK_FINANCE_POSTING_ENABLED:'false',OVERBACK_ACCOUNTING_ACTIVATION_ENABLED:'false',NEXT_TELEMETRY_DISABLED:'1'};
function start(args){return spawn('pnpm',['--filter','@overback/dashboard','exec','next',...args],{env,stdio:['ignore','pipe','pipe'],detached:true});}
function capture(proc){for(const stream of [proc.stdout,proc.stderr])stream.on('data',chunk=>{logs=(logs+String(chunk)).slice(-200000)});}
async function until(fn,label,timeout=30000){const end=Date.now()+timeout;while(Date.now()<end){if(await fn())return;await sleep(100)}throw Error(label+' timed out');}
async function assertReceiptRetry(page){
 // Regression: an ambiguous error leaves the same receipt and request key in place.
 fixedReceiptMode=true;
 const receiptLine=page.locator('[data-slot=purchase-line]').first();
 await page.getByLabel('رقم فاتورة المورد',{exact:true}).fill('QA-FIX-987');
 await receiptLine.getByLabel('الكمية',{exact:true}).fill('2');
 await receiptLine.getByLabel('تكلفة الوحدة بالريال اليمني',{exact:true}).fill('500');
 await receiptLine.getByLabel('رقم الدفعة',{exact:true}).fill('QA-FIX-LOT');
 await receiptLine.getByLabel('انتهاء الصلاحية (اختياري)',{exact:true}).fill('2099-12-31');
 const receiptSubmit=page.getByRole('button',{name:'تأكيد استلام المشتريات',exact:true});
 await receiptSubmit.click();
 const receiptError=page.getByText(/تعذر تأكيد الحفظ/);await receiptError.waitFor();
 await receiptError.scrollIntoViewIfNeeded();
 assert.equal(await page.getByLabel('رقم فاتورة المورد',{exact:true}).inputValue(),'QA-FIX-987');
 assert.equal(await page.getByLabel('المورد',{exact:true}).inputValue(),qaSupplier.id);
 assert.equal(await page.getByLabel('متغير المنتج',{exact:true}).inputValue(),variantId);
 assert.equal(await receiptLine.getByLabel('الكمية',{exact:true}).inputValue(),'2');
 assert.equal(await receiptLine.getByLabel('تكلفة الوحدة بالريال اليمني',{exact:true}).inputValue(),'500');
 assert.equal(await receiptLine.getByLabel('رقم الدفعة',{exact:true}).inputValue(),'QA-FIX-LOT');
 assert.equal(await receiptLine.getByLabel('انتهاء الصلاحية (اختياري)',{exact:true}).inputValue(),'2099-12-31');
 await page.screenshot({path:join(output,'screenfix-preserved-receipt.png')});
 await receiptSubmit.click();await page.waitForURL(base+'/inventory/receipts/'+fixedReceiptId);
 await page.getByText('QA-FIX-987',{exact:true}).waitFor();
 await page.screenshot({path:join(output,'screenfix-receipt-detail.png')});
 assert.equal(fixedReceiptRequests.length,2);
 fixedReceiptMode=false;
 console.log('PASS screenfix receipt: errors retain all fields, replay keeps request ID and exact payload, and success opens its receipt.');
}
try{
 // Independently exercise the actual network-only worker source, without browser install heuristics.
 const listeners=new Map();let failures=0,fetches=0;
 runInNewContext(await readFile('apps/dashboard/public/dashboard-sw.js','utf8'),{self:{location:{origin:base},addEventListener:(name,handler)=>listeners.set(name,handler)},URL,Response,AbortController,setTimeout,clearTimeout,fetch:async(request,options)=>{fetches++;assert.equal(options.cache,'no-store');if(failures>0){failures--;throw Error('network');}return new Response('network response')}});
 const swFetch=listeners.get('fetch');
 const request={method:'GET',mode:'navigate',url:base+'/'};
 const dispatch=r=>{let response;swFetch({request:r,respondWith:v=>{response=v}});return response};
 assert.equal(await (await dispatch(request)).text(),'network response');
 failures=1;assert.equal(await (await dispatch(request)).text(),'network response');
 assert.equal(fetches,3,'Retry a transient failure exactly once');
 failures=2;const offline=await dispatch(request);assert.equal(offline.status,503);assert.equal(offline.headers.get('Cache-Control'),'no-store');const fallback=await offline.text();
 assert.match(fallback,/تعذر الوصول إلى أوفر باك/);assert.doesNotMatch(fallback,/لا يوجد اتصال بالإنترنت/);
 assert.equal(fetches,5);
 failures=2;assert.equal((await dispatch({...request,url:base+'/auth/callback'})).status,503);
 assert.equal(failures,1,'Do not replay authentication callbacks');
 assert.equal(dispatch({...request,method:'POST'}),undefined);assert.equal(dispatch({...request,mode:'cors'}),undefined);assert.equal(dispatch({...request,url:'https://example.invalid/'}),undefined);assert.equal(fetches,6);
 // Build and run the actual production Next.js dashboard with loopback-only Auth.
 const build=start(['build']);capture(build);
 const code=await new Promise((resolve,reject)=>{build.once('error',reject);build.once('exit',resolve)});
 assert.equal(code,0,'Dashboard production build failed');
 child=start(['start','--hostname','127.0.0.1','--port',String(port)]);capture(child);
 await until(async()=>{try{return (await fetch(base,{signal:AbortSignal.timeout(2000)})).ok}catch{return false}},'Next startup',90000);
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.OVERBACK_BROWSER_EXECUTABLE?{executablePath:process.env.OVERBACK_BROWSER_EXECUTABLE}:{})});
 const context=await browser.newContext({viewport:{width:390,height:844}});
 await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
 const page=await context.newPage();
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto(base,{waitUntil:'networkidle'});
 const manifest=await (await fetch(base+'/dashboard.webmanifest')).json();assert.equal(manifest.id,'/');assert.equal(manifest.start_url,'/');assert.equal(manifest.display,'standalone');
 assert.equal(await page.locator('link[rel=manifest]').getAttribute('href'),'/dashboard.webmanifest');
 await page.getByRole('heading',{name:'إدارة المتجر',exact:true}).waitFor();
 await page.getByRole('link',{name:'إنشاء حساب موظف'}).waitFor();
 assert.equal(await page.getByRole('button',{name:'تثبيت تطبيق الإدارة'}).count(),0,'Login is single-purpose');
 assert.equal(await page.locator('[aria-label="مظهر لوحة الإدارة"]').count(),0,'No theme control on login');
 for(const [width,height] of [[320,640],[390,844],[768,1024],[1440,900]]){
  await page.setViewportSize({width,height});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Login overflow '+width);
  const panel=await page.locator('[data-workspace=sign-in] [data-slot=card]').boundingBox();assert.ok(panel&&panel.width>=Math.min(280,width-40)&&panel.width<=424,'Login panel width '+width);
  const submitBox=await page.getByRole('button',{name:'تسجيل الدخول',exact:true}).boundingBox();assert.ok(submitBox&&submitBox.height>=44&&submitBox.width>=240,'Login touch target '+width);
  await page.screenshot({path:join(output,'login-'+width+'.png')});
 }
 await page.setViewportSize({width:390,height:844});
 await until(async()=>await page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration('/'))),'Shared dashboard worker');
 const email=page.locator('input[name=email]'),password=page.locator('input[name=password]');
 const recoverLink=page.getByRole('link',{name:'نسيت كلمة المرور؟'});assert.ok((await recoverLink.boundingBox()).height>=44,'Recovery target height');
 await email.fill('qa@example.invalid');await password.fill('local-qa-not-a-real-account');
 // Prove client hydration before testing a server action.
 await page.getByRole('button',{name:'إظهار كلمة المرور'}).click();
 await until(async()=>await password.getAttribute('type')==='text','Hydration');
 await page.getByRole('button',{name:'إخفاء كلمة المرور'}).click();
 const submit=page.locator('button[type=submit]');
 await submit.click();
 await until(()=>authRequests===1&&typeof releaseAuth==='function','Password request');
 await until(async()=>await submit.isDisabled()&&(await submit.getAttribute('aria-busy'))==='true','Pending button');
 assert.match(await submit.innerText(),/جارٍ تسجيل الدخول/);
 await page.screenshot({path:join(output,'login-pending.png')});
 assert.equal(authRequests,1);
 releaseAuth();
 await page.getByRole('alert').filter({hasText:'تعذر تسجيل الدخول'}).waitFor();
 assert.equal(await submit.isEnabled(),true);
 assert.equal(authRequests,1);
 await email.fill('qa@example.invalid');await password.fill('local-qa-not-a-real-account');
 authStatus=429;releaseAuth=undefined;
 await submit.click();await until(()=>authRequests===2&&typeof releaseAuth==='function','Rate limit request');
 await until(async()=>await submit.isDisabled(),'Second pending');
 releaseAuth();
 await page.getByRole('alert').filter({hasText:'تعذر الاتصال بخدمة المصادقة'}).waitFor();
 assert.equal(await submit.isEnabled(),true);
 let releaseRoute,routeStarted=false;
 await page.route(url=>url.pathname==='/recover',async route=>{
  if(route.request().headers().rsc==='1'){
   routeStarted=true;await new Promise(resolve=>{releaseRoute=resolve});
  }
  await route.continue();
 });
 await page.getByRole('link',{name:'نسيت كلمة المرور؟'}).click();
 await until(()=>routeStarted,'Client navigation request');
 await until(async()=>await page.locator('.ui-link-pending,.ui-route-loader').first().isVisible(),'Navigation pending');
 await page.screenshot({path:join(output,'navigation-pending.png')});
 releaseRoute();
 await page.getByRole('heading',{name:'استرداد كلمة المرور'}).waitFor();
 await until(async()=>await page.locator('.ui-link-pending,.ui-route-loader').count()===0,'Pending state clears');
 await page.getByRole('link',{name:'العودة إلى تسجيل الدخول'}).click();
 await page.getByRole('button',{name:'تسجيل الدخول',exact:true}).waitFor();
 // Successful staff login using the isolated synthetic Auth session, never production.
 await email.fill('qa@example.invalid');await password.fill('local-qa-not-a-real-account');
 authStatus=200;releaseAuth=undefined;
 await submit.click();await until(()=>authRequests===3&&typeof releaseAuth==='function','Successful password request');
 releaseAuth();
 await page.getByRole('heading',{name:'نظرة عامة',exact:true}).waitFor();
 await page.locator('[data-metric]').first().waitFor();
 await until(async()=>await page.getByRole('status',{name:'جارٍ تحميل الإحصائيات'}).count()===0,'First metrics loaded');
 if(alertsOffReceiptOnly){
  fixedReceiptMode=true;inventoryLookupFixture=true;
  await page.goto(base+'/inventory?tab=receipts',{waitUntil:'domcontentloaded'});
  await page.getByRole('link',{name:'QA-FIX-987',exact:true}).click();
  await page.waitForURL(base+'/inventory/receipts/'+fixedReceiptId);
  await page.getByText('QA-FIX-987',{exact:true}).waitFor();
  await page.screenshot({path:join(output,'screenfix-alerts-off.png')});
  receiptSearchFixture=true;
  await page.goto(base+'/inventory?tab=receipts&new=1&variant='+variantId,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'بحث عن المورد',exact:true}).click();
  await page.getByLabel('المورد',{exact:true}).selectOption(qaSupplier.id);
  await assertReceiptRetry(page);
  receiptSearchFixture=false;fixedReceiptMode=true;
  membershipRole='sales';
  await page.goto(base+'/inventory/receipts/'+fixedReceiptId,{waitUntil:'domcontentloaded'});
  await page.waitForURL(base+'/');
  assert.equal(await page.getByText('QA-FIX-987',{exact:true}).count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS receipt without inventory alerts: authorized list links to receipt; sales direct access is rejected.');
 }else{
 // React server rendering drops multi-child <title> values. Inspect the HTML before hydration too.
 const overviewHTML=await (await context.request.get(base+'/admin')).text();
 for(const currency of ['YER','SAR']){
  const chart=page.getByRole('img',{name:new RegExp('حركة المبيعات '+currency)});
  await chart.waitFor();
  assert.equal(await chart.locator('circle').count(),7);
  const labels=await chart.locator('circle title').allTextContents();
  assert.equal(labels.length,7);
  for(const label of labels){
   assert.ok(label.endsWith(' '+currency));
   assert.ok(overviewHTML.includes('<title>'+label+'</title>'),'Server and browser must agree on sales point labels');
  }
 }
 assert.equal(readinessRequests,0,'Store summary does not query setup tools');
 const desk=page.getByRole('navigation',{name:'التنقل السريع'});
 assert.equal(await page.locator('.admin-shell').count(),0,'Store home is independent');
 assert.deepEqual(await desk.getByRole('link').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href'))),['/admin','/admin/orders','/admin/products','/admin/inventory']);
 assert.equal(await page.getByRole('link',{name:'إضافة صنف'}).getAttribute('href'),'/admin/inventory/new');
 for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Store overflow '+width);
  const nav=width<=820?desk:page.getByRole('navigation',{name:'أقسام المتجر'});
  await nav.waitFor();
  await page.waitForTimeout(200);
  const bounds=await nav.boundingBox();
  await page.screenshot({path:join(output,'console-'+width+'.png'),fullPage:true});
  assert.ok(width<=820?bounds.y>700:bounds.x>=width-260,'Store navigation placement '+width);
 }
 await page.setViewportSize({width:390,height:844});
 await page.goto(base+'/account');
 // Streamed route fragments can temporarily duplicate text outside the active main.
 const sessionSection=page.locator('#admin-main:visible section').filter({
  has:page.getByRole('heading',{name:'جلسات الحساب المسجلة',exact:true})
 });
 await sessionSection.getByText('الجلسة الحالية · Windows',{exact:true}).waitFor();
 assert.equal(await sessionSection.getByText(/^الجلسة الحالية · /).count(),1);
 await page.goto(base+'/');await page.getByRole('heading',{name:'نظرة عامة',exact:true}).waitFor();
 // Hold membership lookup inside the page, not auth.getClaims in proxy.
 const previousUsers=userRequests;holdUser=true;userGate=new Promise(resolve=>{releaseUser=resolve});
 await page.reload({waitUntil:'commit'});
 await until(()=>userRequests>previousUsers,'Held membership request');
 const loader=page.locator('[data-workspace=loading]');await loader.waitFor({timeout:20000});
 const bounds=await loader.boundingBox();assert.ok(bounds&&bounds.width>=389&&bounds.height>=840,'Loader fills viewport');
 await loader.getByText('أوفر باك',{exact:true}).waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Loader overflow');
 await page.screenshot({path:join(output,'branded-loading.png')});
 holdUser=false;releaseUser();
 await page.getByRole('heading',{name:'نظرة عامة',exact:true}).waitFor();
 await until(async()=>await loader.count()===0,'Branded loader clears');
 // Hold the actual authenticated REST HEAD queries, not the entire Next response.
 const previous=metricRequests;holdMetrics=true;metricsGate=new Promise(resolve=>{releaseMetrics=resolve});
 const reload=page.reload({waitUntil:'commit'});
 await reload;
 await until(()=>metricRequests>previous,'Held metrics requests');
 await desk.waitFor();
 assert.equal(await desk.getByRole('link',{name:'المخزون'}).getAttribute('href'),'/admin/inventory');
 await page.getByRole('status',{name:'جارٍ تحميل الإحصائيات'}).waitFor();
 assert.equal(await page.locator('[data-metric]').count(),0);
 await page.screenshot({path:join(output,'staff-metrics-pending.png')});
 holdMetrics=false;releaseMetrics();
 await until(async()=>await page.locator('[data-metric]').count()===4,'All metrics visible');
 await until(async()=>await page.getByRole('status',{name:'جارٍ تحميل الإحصائيات'}).count()===0,'Metrics pending clears');
 const recentCard=page.locator('[data-slot=card]').filter({has:page.getByRole('heading',{name:'آخر الطلبات',exact:true})});
 await recentCard.getByRole('link',{name:/طلب /}).first().waitFor();
 assert.equal(await recentCard.locator('a[href^="/admin/orders/"]').count(),qaOrders.length);
 assert.ok(await recentCard.locator('a[href="/admin/orders/'+preparingId+'"]').isVisible());
 const recentQueries=orderQueries.filter(q=>/^id,status,created_at(?:,order_number)?$/.test(q.select??''));
 assert.ok(recentQueries.length>0,'Overview fetches only recent order summary columns');
 assert.ok(recentQueries.every(q=>q.limit==='5'&&q.order==='created_at.desc,id.desc'),'Overview request bounded to five newest rows');
 await recentCard.locator('a[href="/admin/orders/'+preparingId+'"]').click();
 await page.getByRole('heading',{name:'إدارة الطلب'}).waitFor();
 await page.getByText('عميل التجهيز',{exact:true}).waitFor();
 assert.equal(await page.locator('.admin-shell').count(),0);
 await desk.getByRole('link',{name:'الطلبات'}).click();
 await page.getByRole('searchbox').or(page.getByLabel('اسم العميل أو الهاتف أو رقم الطلب')).first().waitFor();
 await desk.getByRole('button',{name:'المزيد'}).click();
 const mobileMenu=page.getByRole('dialog',{name:'قائمة الإدارة'});
 await mobileMenu.waitFor();
 await mobileMenu.getByRole('link',{name:'الرئيسية'}).click();
 await page.locator('[data-metric]').first().waitFor();
 await mobileMenu.waitFor({state:'hidden'});
 await page.goto(base+'/admin/payments');
 await page.getByRole('button',{name:'إضافة وسيلة'}).click();
 const method=page.getByRole('dialog',{name:'إضافة وسيلة دفع'});
 await method.getByLabel('اسم البنك أو المحفظة').fill('QA Bank');
 await method.getByLabel('رقم الحساب أو المحفظة').fill('0123456');
 await method.getByLabel('اسم صاحب الحساب').fill('QA Customer');
 await method.getByRole('button',{name:'حفظ',exact:true}).click();
 await method.getByText('ارفع الشعار قبل تفعيل الوسيلة.').waitFor();
 assert.equal(await method.getByLabel('رقم الحساب أو المحفظة').inputValue(),'0123456');
 const saveBounds=await method.getByRole('button',{name:'حفظ',exact:true}).boundingBox();
 const modalBounds=await method.boundingBox();
 assert.ok(saveBounds && modalBounds && saveBounds.y+saveBounds.height<=modalBounds.y+modalBounds.height,'Save stays inside payment dialog');
 await page.screenshot({path:join(output,'console-payment.png')});
 await page.keyboard.press('Escape');
 await method.waitFor({state:'hidden'});
 await page.getByRole('button',{name:'إجراءات QA wallet'}).click();
 await page.getByRole('menuitem',{name:'تعديل'}).click();
 const editMethod=page.getByRole('dialog',{name:'تعديل وسيلة الدفع'});
 await editMethod.waitFor();
 assert.equal(await editMethod.getByLabel('رقم الحساب أو المحفظة').inputValue(),qaPayment.account_number);
 assert.equal(await editMethod.getByLabel('رقم الحساب أو المحفظة').isEditable(),false);
 await page.keyboard.press('Escape');
 lifecycleFixture=true;
 await page.goto(base+'/admin/inventory/new');
 await page.getByLabel('اسم الصنف',{exact:true}).fill('صنف تجريبي');
 await page.getByText('إنشاء خيارات حسب اللون أو المقاس',{exact:true}).click();
 await page.getByPlaceholder('أسود، أبيض').fill('أسود، أبيض');
 await page.getByRole('button',{name:'توليد الخيارات (2)'}).click();
 await page.getByRole('button',{name:'تأكيد استبدال الخيارات ومدخلاتها'}).click();
 await page.locator('input[name="1_label"]').waitFor();
 assert.equal(await page.locator('input[name="1_label"]').inputValue(),'أبيض');
 await page.locator('input[name="0_qty"]').fill('3');
 await page.getByRole('heading',{name:'تسجيل شراء آجل'}).waitFor();
 await page.locator('input[name="0_qty"]').fill('');
 await page.getByRole('heading',{name:'تسجيل شراء آجل'}).waitFor({state:'hidden'});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'New stock form overflow');
 await page.screenshot({path:join(output,'console-inventory.png')});
 lifecycleFixture=false;
 console.log('PASS new console, charts, RTL, orders and sidebar');
 // Exercise the separate staff navigation on its own account route.
 await page.goto(base+'/account');
 await page.getByRole('button',{name:'بحث في لوحة الإدارة'}).click();
 const command=page.getByRole('dialog',{name:'بحث في لوحة الإدارة'});await command.waitFor();
 await command.getByRole('combobox',{name:'البحث عن قسم'}).fill('الموردون');await command.getByRole('option',{name:/الموردون/}).waitFor();
 await until(async()=>await command.getByRole('option',{name:/الموردون/}).count()===1,'Command results filtered');await page.keyboard.press('Escape');await command.waitFor({state:'hidden'});
 assert.equal(await page.getByRole('button',{name:'بحث في لوحة الإدارة'}).evaluate(el=>document.activeElement===el),true,'Command focus restored');
 await page.getByRole('button',{name:'بحث في لوحة الإدارة'}).click();await command.waitFor();assert.equal(await command.getByRole('combobox').inputValue(),'');await command.getByRole('button',{name:'إغلاق',exact:true}).click();await command.waitFor({state:'hidden'});
 await page.getByRole('button',{name:'فتح القائمة'}).click();const drawer=page.getByRole('dialog',{name:'قائمة الإدارة'});await drawer.waitFor();
 assert.ok(await drawer.getByRole('button',{name:'تثبيت تطبيق الإدارة'}).isVisible(),'Install available after sign-in');
 await drawer.getByRole('button',{name:'توسيع المخزون والمشتريات'}).click();await drawer.getByRole('link',{name:'الموردون',exact:true}).waitFor();await page.keyboard.press('Escape');await drawer.waitFor({state:'hidden'});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Dashboard mobile overflow');
 const bar=page.getByRole('navigation',{name:'التنقل السريع'});await bar.waitFor();assert.ok(await bar.getByRole('link',{name:'الرئيسية'}).isVisible());assert.ok(await bar.getByRole('link',{name:'المخزون',exact:true}).isVisible());assert.equal(await bar.getByRole('link',{name:'الموظفون',exact:true}).count(),0);
 await page.setViewportSize({width:360,height:780});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'360px overflow');
 await page.setViewportSize({width:768,height:1024});assert.ok(await bar.isVisible());assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Tablet overflow');
 await page.setViewportSize({width:1440,height:900});await bar.waitFor({state:'hidden'});assert.ok(await page.locator('.admin-sidebar').isVisible());assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Desktop overflow');
 // Approved desktop geometry: fixed compact sidebar and self-contained command trigger.
 for(const width of [320,390,768,1024,1440]){
  await page.setViewportSize({width,height:900});
  const geometry=await page.locator('.workspace-topbar').evaluate(header=>{
   const search=header.querySelector('.admin-command-trigger'),box=search.getBoundingClientRect();
   const children=[...header.querySelector('.ob-header-actions').children].filter(el=>el.getClientRects().length>0);
   const rects=children.map(el=>el.getBoundingClientRect());
   const overlap=rects.some((a,i)=>rects.slice(i+1).some(b=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1));
   const contents=[...search.children].filter(el=>el.getClientRects().length>0).map(el=>el.getBoundingClientRect());
   const contained=contents.every(r=>r.left>=box.left-1&&r.right<=box.right+1);
   const sidebar=document.querySelector('.workspace-sidebar');
   return {sidebar:sidebar.getBoundingClientRect().width,search:box.width,contained,overlap,scroll:document.documentElement.scrollWidth,viewport:innerWidth};
  });
  assert.ok(!geometry.overlap&&geometry.contained&&geometry.scroll<=width+1,'Header geometry '+width+': '+JSON.stringify(geometry));
  if(width>=1024){assert.ok(Math.abs(geometry.sidebar-190)<=1,'Approved sidebar width');assert.ok(geometry.search>=179,'Desktop command width');}
  await page.screenshot({path:join(output,'workspace-header-'+width+'.png')});
 }
 // Hold catalog data, not auth. The module header and navigation must arrive before its list.
 await page.setViewportSize({width:390,height:844});
 const beforeCatalog=catalogRequests,beforeCatalogMetrics=catalogMetricRequests;holdCatalog=true;catalogGate=new Promise(resolve=>{releaseCatalog=resolve});
 const navStart=Date.now();await page.getByRole('navigation',{name:'التنقل السريع'}).getByRole('link',{name:'الكتالوج',exact:true}).click();
 await until(()=>catalogRequests>beforeCatalog,'Held catalog request');
 await until(()=>catalogMetricRequests>=beforeCatalogMetrics+3,'Catalog totals requested in parallel with held list');
 await page.locator('header.admin-header').getByRole('heading',{name:'المنتجات',exact:true}).waitFor();
 await page.getByRole('status',{name:'جارٍ تحميل المحتوى'}).waitFor();
 assert.ok(await page.getByRole('navigation',{name:'التنقل السريع'}).isVisible());
 console.log('Catalog shell visible before data in '+(Date.now()-navStart)+' ms (local isolated QA)');
 holdCatalog=false;releaseCatalog();await page.getByRole('status',{name:'جارٍ تحميل المحتوى'}).waitFor({state:'hidden'});
 // Keep navigation visible during slow private support and review queries.
 for(const [path,rpc,title,empty] of [['/support','overback_support_ticket_page','خدمة العملاء','لا توجد تذاكر في هذه الحالة.'],['/reviews','overback_review_moderation_page_v2','تقييمات المنتجات','لا توجد تقييمات في هذه الحالة.']]){
  const before=moduleRequests;heldModule='/rest/v1/rpc/'+rpc;moduleGate=new Promise(resolve=>{releaseModule=resolve});
  await page.goto(base+path,{waitUntil:'commit'});await until(()=>moduleRequests>before,'Held '+rpc);
  await page.getByRole('heading',{name:title,exact:true}).waitFor();await page.getByRole('status',{name:'جارٍ تحميل المحتوى'}).waitFor();
  assert.ok(await page.getByRole('navigation',{name:'التنقل السريع'}).isVisible());
  heldModule='';releaseModule();await page.getByText(empty,{exact:true}).waitFor();await page.getByRole('status',{name:'جارٍ تحميل المحتوى'}).waitFor({state:'hidden'});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Module overflow '+path);
 }
 // Read-only finance overview must not fetch accounts for a closed draft.
 openingFixture=true;const beforeAccounts=financeAccountRequests;
 await page.goto(base+'/payments/opening',{waitUntil:'domcontentloaded'});await page.getByText('لا توجد تسويات في هذه الصفحة.',{exact:true}).waitFor();
 assert.equal(financeAccountRequests,beforeAccounts,'Draft-only accounts are not requested on overview');
 await page.getByRole('link',{name:'إعداد مسودة',exact:true}).click();const draft=page.getByRole('dialog',{name:'إعداد تسوية افتتاحية'});await draft.waitFor();const openingAccount=draft.locator('[data-slot=card]').filter({has:page.getByRole('heading',{name:'صندوق الاختبار',exact:true})});await openingAccount.waitFor();await openingAccount.getByText('YER',{exact:true}).waitFor();assert.equal(await openingAccount.locator('input[name=account_id]').inputValue(),fixtureId(71));assert.equal(await openingAccount.locator('input[name=amount]').count(),1);
 assert.equal(financeAccountRequests,beforeAccounts+1,'Draft account load on demand');assert.equal(await draft.getByRole('button',{name:'حفظ المسودة للمراجعة'}).count(),1);
 openingFixture=false;
 // Slow finance list cannot block the authorized workspace, even when opening preview is unavailable.
 const beforeFinanceList=moduleRequests;heldModule='/rest/v1/rpc/overback_finance_subaccounts';moduleGate=new Promise(resolve=>{releaseModule=resolve});
 await page.goto(base+'/payments/accounts',{waitUntil:'commit'});
 await until(()=>moduleRequests>beforeFinanceList,'Held finance accounts');
 await page.locator('header.admin-header').getByRole('heading',{name:'الحسابات المالية',exact:true}).waitFor();
 await page.getByRole('status',{name:'جارٍ تحميل المحتوى'}).waitFor();
 assert.ok(await page.getByRole('navigation',{name:'التنقل السريع'}).isVisible());
 heldModule='';releaseModule();
 await page.getByText('صندوق الاختبار',{exact:true}).filter({visible:true}).waitFor();
 await page.getByRole('status',{name:'جارٍ تحميل المحتوى'}).waitFor({state:'hidden'});
 await page.goto(base+'/payments/accounts?kind=cash',{waitUntil:'domcontentloaded'});const createAccountDialog=page.getByRole('dialog',{name:'إضافة صندوق نقدي'});await createAccountDialog.waitFor();assert.equal(await createAccountDialog.locator('input[name=identity_key]').count(),0);assert.match(await createAccountDialog.locator('input[name=id]').inputValue(),/^[a-f0-9-]{36}$/);await createAccountDialog.getByText('يُنشأ الرمز الداخلي للحساب تلقائياً عند الحفظ.',{exact:true}).waitFor();await createAccountDialog.getByLabel('اسم الحساب',{exact:true}).fill('QA generated account');await createAccountDialog.getByRole('button',{name:'تسجيل الحساب',exact:true}).click();await page.getByText('تم تسجيل هوية الحساب دون أي رصيد.',{exact:true}).waitFor();assert.equal(createdFinanceAccount.p_label,'QA generated account');
 // Verify the financial state against the queue even when opening an old bookmarked completion URL.
 membershipRole='accountant';
 await page.setViewportSize({width:320,height:800});
 const refundsPath=base+'/payments/failed-refunds';
 await page.goto(refundsPath+'?page=1&result=saved&focus='+refundFixture.order_id,{waitUntil:'domcontentloaded'});
 await page.getByText('بانتظار الاسترداد',{exact:true}).waitFor();
 assert.equal(await page.getByText(/تم تسجيل الاسترداد/).count(),0);
 assert.equal(refundWrites,0);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Refund queue overflow');
 await page.getByRole('button',{name:'تسجيل الاسترداد المدفوع'}).click();
 const refundDialog=page.getByRole('dialog',{name:/تسجيل استرداد الطلب/});await refundDialog.waitFor();
 await refundDialog.getByText('104.00 SAR',{exact:true}).waitFor();
 await refundDialog.getByText('محفظة الاختبار',{exact:true}).waitFor();
 assert.ok(await refundDialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Refund dialog overflow');
 await refundDialog.locator('input[name=reference]').fill('QA-REF-291');
 await refundDialog.locator('input[name=note]').fill('QA confirmed');
 await page.screenshot({path:join(output,'refund-confirm-320.png')});
 await refundDialog.getByRole('button',{name:'تسجيل الاسترداد',exact:true}).click();
 assert.equal(refundWrites,0,'No posting before explicit payment confirmation');
 await refundDialog.getByRole('checkbox').click();
 await refundDialog.getByRole('button',{name:'تسجيل الاسترداد',exact:true}).click();
 await page.getByText('QA-REF-291',{exact:true}).waitFor();
 assert.equal(new URL(page.url()).searchParams.get('page'),'1');
 assert.equal(refundWrites,1);assert.equal(await page.getByRole('button',{name:'تسجيل الاسترداد المدفوع'}).count(),0);
 await page.reload();await page.getByText('تم الاسترداد',{exact:true}).waitFor();assert.equal(refundWrites,1);
 await page.screenshot({path:join(output,'refund-record-320.png')});
 membershipRole='sales';const refundBefore=refundReads;
 await page.goto(refundsPath,{waitUntil:'domcontentloaded'});await page.waitForURL(base+'/');
 assert.equal(refundReads,refundBefore,'Sales staff do not query the refund queue');
 membershipRole='owner';await page.setViewportSize({width:390,height:844});
 console.log('PASS refund approval, verified status, page retention and role isolation');
 inspectFixture=true;membershipRole='inventory';await page.setViewportSize({width:320,height:800});
 await page.goto(base+'/returns?page=1');
 await page.getByRole('button',{name:'فحص المرتجع الجزئي'}).click();
 const inspectDialog=page.getByRole('dialog',{name:/فحص المرتجع/});
 const lotField=n=>inspectDialog.getByLabel('الصالح للبيع من دفعة QA-'+n,{exact:true});
 const inspectSubmit=inspectDialog.getByRole('button',{name:'تسجيل الفحص',exact:true});
 assert.equal(await lotField(3).isEditable(),false);assert.ok(await inspectSubmit.isDisabled());
 await lotField(1).fill('2');await lotField(2).fill('1');
 await inspectDialog.getByText('مجموع الدفعات 3 يتجاوز الكمية المرتجعة 2.',{exact:true}).waitFor();
 assert.ok(await inspectSubmit.isDisabled());assert.equal(inspectionWrites,0);
 await lotField(2).fill('0');await inspectDialog.getByRole('checkbox').click();
 await lotField(1).fill('1');assert.equal(await inspectDialog.getByRole('checkbox').isChecked(),false);
 await inspectDialog.locator('input[name=note]').fill('QA mixed');
 await inspectDialog.getByRole('checkbox').click();
 await inspectDialog.getByText('يعود للمخزون 1',{exact:true}).waitFor();
 await inspectDialog.getByText('غير صالح للبيع 1',{exact:true}).waitFor();
 assert.ok(await inspectDialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Inspection overflow');
 await page.screenshot({path:join(output,'partial-inspection-320.png')});
 await inspectSubmit.click();await page.getByText('حالة المرتجع الآن · بانتظار دفع الاسترداد',{exact:true}).waitFor();
 assert.equal(inspectionWrites,1);assert.equal(new URL(page.url()).searchParams.get('page'),'1');
 await page.reload();await page.getByText('مرتجع جزئي',{exact:true}).waitFor();assert.equal(inspectionWrites,1);
 assert.equal(await page.getByRole('button',{name:'تسجيل الاسترداد'}).count(),0);
 console.log('PASS mixed lot ceilings, expiry exclusion, reconfirmation, inspection and refresh');
 inspectFixture=false;membershipRole='owner';await page.setViewportSize({width:390,height:844});
 for(const t of qaTransferRows)t.receipt_path=t.order_id+'/receipt';
 // Pending transfer review prioritizes old submissions, and overdue is a server-side filter.
 await page.goto(base+'/payments?tab=review&status=submitted',{waitUntil:'domcontentloaded'});
 await page.getByText('مرجع العميل: QA-211',{exact:true}).waitFor();
 await page.getByText('مرجع العميل: QA-212',{exact:true}).waitFor();
 assert.ok(transferQueueReads.some(q=>q.status==='eq.submitted'&&q.order?.startsWith('submitted_at.asc')));
 await page.getByRole('link',{name:'متأخرة أكثر من 24 ساعة',exact:true}).click();
 await page.getByText('التحويلات التي مضى على إرسال إيصالها أكثر من 24 ساعة.',{exact:true}).waitFor();
 await page.getByText('مراجعة متأخرة — مضى أكثر من 24 ساعة على إرسال الإيصال.',{exact:true}).waitFor();
 assert.equal(await page.getByText('مرجع العميل: QA-212',{exact:true}).count(),0);
 assert.ok(transferQueueReads.some(q=>q.submitted_at?.startsWith('lt.')&&q.status==='eq.submitted'));
 // Reject a stale reviewer form before fetching or verifying a different receipt.
 const staleTransfer=qaTransferRows[1];staleTransfer.receipt_path=staleTransfer.order_id+'/receipt';
 await page.goto(base+'/payments?tab=review&order='+staleTransfer.order_id,{waitUntil:'domcontentloaded'});
 await page.getByText('التحقق من الأموال المستلمة',{exact:true}).click();
 assert.equal(await page.locator('input[name=receipt_path]').inputValue(),staleTransfer.receipt_path);
 await page.getByLabel('المرجع الفعلي من كشف الحساب',{exact:true}).fill('QA-STALE');
 await page.getByLabel(/المبلغ المستلم فعلياً/).fill('1500');
 await page.getByLabel('ملاحظات التحقق',{exact:true}).fill('QA stale proof');
 await page.getByLabel(/تحققت من وصول كامل المبلغ/).check();
 staleTransfer.receipt_path=staleTransfer.order_id+'/receipt-v1';
 const stalePreview=await page.request.get(base+'/payments/receipt/'+staleTransfer.order_id+'?version=receipt');
 assert.equal(stalePreview.status(),409);
 await page.getByRole('button',{name:'اعتماد التحويل',exact:true}).click();
 await page.getByText('تغيرت صورة الإثبات. حدّث الصفحة وراجع الصورة الجديدة.',{exact:true}).waitFor();
 assert.ok(receiptVersionReads>=2);assert.equal(receiptVerifyCalls,0);
 assert.ok(proofReads.some(ids=>ids.length===2&&new Set(ids).size===2));
 const reviewedPath=staleTransfer.receipt_path,reviewUrl=base+'/payments?tab=review&order='+staleTransfer.order_id;
 proofState='pending';await page.goto(reviewUrl,{waitUntil:'domcontentloaded'});
 const pendingProof=page.getByText('بانتظار إثبات مصحح',{exact:true});await pendingProof.waitFor();
 assert.equal(await page.getByText('التحقق من الأموال المستلمة',{exact:true}).count(),0);
 for(const colorScheme of ['light','dark']){
  await page.emulateMedia({colorScheme});await page.locator('html.'+colorScheme).waitFor();
  for(const width of [320,390,768,1440]){
   await page.setViewportSize({width,height:844});
   await pendingProof.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'proof overflow '+width);
   if(width===390)await page.screenshot({path:join(output,'review-'+colorScheme+'.png')});
  }
 }
 await page.emulateMedia({colorScheme:'light'});await page.setViewportSize({width:390,height:844});
 await page.getByText('رفض التحويل وإلغاء الطلب',{exact:true}).click();
 await page.getByLabel('سبب الرفض',{exact:true}).fill('QA stale rejection');
 await page.getByLabel(/تحققت من عدم استلام أي أموال/).check();
 proofState='corrected';staleTransfer.receipt_path=staleTransfer.order_id+'/receipt-v2';
 await page.getByRole('button',{name:'رفض التحويل',exact:true}).click();
 await page.getByText(/تغيّرت حالة الإثبات/).waitFor();
 const corrected=page.getByText(/استلمنا إثباتًا مصححًا/);await corrected.waitFor();
 assert.deepEqual(rejectionAttempts,[{p_order:staleTransfer.order_id,p_path:reviewedPath,p_state:'pending',p_note:'QA stale rejection'}]);
 assert.equal(await page.locator('input[name=reviewed_path]').inputValue(),staleTransfer.receipt_path);
 assert.equal(await page.getByLabel('سبب الرفض',{exact:true}).inputValue(),'');
 await corrected.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
 await page.screenshot({path:join(output,'review-corrected.png')});
 proofState='missing';await page.goto(reviewUrl,{waitUntil:'domcontentloaded'});
 await page.getByText(/تعذر التحقق من حالة الإثبات/).waitFor();
 assert.equal(await page.locator('input[name=reviewed_path],input[name=receipt_path]').count(),0);
 proofState='original';for(const t of qaTransferRows)t.receipt_path=null;
 console.log('PASS batched proof review, stale rejection, form reset and unavailable contract');
 // Payment logo visibility and saved-path restoration on a real production Next build, isolated mock data only.
 await page.goto(base+'/payments',{waitUntil:'domcontentloaded'});
 const setupSteps=page.getByRole('list',{name:'خطوات إعداد التحويل'});await setupSteps.waitFor();
 assert.equal(await setupSteps.getByRole('listitem').count(),3);
 await page.getByRole('link',{name:'إضافة حساب',exact:true}).click();
 const addPayment=page.getByRole('dialog',{name:'إضافة حساب تحويل'});await addPayment.waitFor();
 await addPayment.getByRole('button',{name:'رفع الشعار',exact:true}).waitFor();
 assert.equal(await addPayment.locator('input[name=logo_path]').inputValue(),'');
 assert.equal(await addPayment.locator('input[type=hidden][name=active]').inputValue(),'false');
 assert.equal(await addPayment.locator('select[name=active]').count(),0,'No activation control during creation');
 await addPayment.getByText('سيُحفظ الحساب غير نشط حتى تكمل الربط المالي.',{exact:true}).waitFor();
 assert.equal(await addPayment.locator('input[type=file]').getAttribute('accept'),'image/jpeg,image/png,image/webp');
 await page.screenshot({path:join(output,'payment-logo-add.png')});
 await page.goto(base+'/payments?edit='+qaPayment.id,{waitUntil:'domcontentloaded'});
 const editPayment=page.getByRole('dialog',{name:'تعديل حالة الحساب'});await editPayment.waitFor();
 await editPayment.getByText('غير مرتبطة بحساب مالي',{exact:true}).waitFor();
 assert.equal(await editPayment.getByRole('link',{name:'إدارة الربط والحساب المالي',exact:true}).getAttribute('href'),'/payments/accounts/details?dest=0&link='+qaPayment.id);
 await editPayment.getByRole('button',{name:'رفع الشعار',exact:true}).waitFor();
 assert.equal(await editPayment.locator('input[name=logo_path]').inputValue(),qaPayment.logo_path,'Stored logo path restored');
 await editPayment.getByRole('button',{name:'إزالة الصورة 1'}).click();
 assert.equal(await editPayment.locator('input[name=logo_path]').inputValue(),'','Logo remove clears path');
 await page.screenshot({path:join(output,'payment-logo-edit.png')});
 qaPaymentAccountState='active';
 await page.goto(base+'/payments?edit='+qaPayment.id,{waitUntil:'domcontentloaded'});
 await editPayment.getByText('الحساب المالي نشط',{exact:true}).waitFor();
 qaPaymentAccountState='closed';
 await page.goto(base+'/payments?edit='+qaPayment.id+'&result=account-closed',{waitUntil:'domcontentloaded'});
 await editPayment.getByText('الحساب المالي مغلق',{exact:true}).waitFor();
 await editPayment.getByText('الحساب المالي المرتبط مغلق. أنشئ وجهة جديدة مرتبطة بحساب صالح.',{exact:true}).waitFor();
 qaPaymentAccountState=null;
 await page.goto(base+'/payments?edit='+qaPayment.id+'&result=requires-account',{waitUntil:'domcontentloaded'});
 const blockedPayment=page.getByRole('dialog',{name:'تعديل حالة الحساب'});await blockedPayment.waitFor();
 await blockedPayment.getByText('لا يمكن تفعيل وجهة التحويل قبل ربطها بحساب مالي نشط يطابق النوع والعملة.',{exact:true}).waitFor();
 assert.equal(await blockedPayment.getByRole('link',{name:'إدارة الربط والحساب المالي',exact:true}).getAttribute('href'),'/payments/accounts/details?dest=0&link='+qaPayment.id);
 await page.goto(base+'/payments',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'حذف الوسيلة غير المستخدمة',exact:true}).click();
 const removal=page.getByRole('dialog',{name:'حذف وسيلة دفع'});await removal.waitFor();await removal.getByRole('checkbox').check();await removal.getByRole('button',{name:'تأكيد الحذف',exact:true}).click();
 await page.getByText('هذه الوسيلة مرتبطة بطلب أو حساب مالي. يمكن إبقاؤها غير نشطة، ولا يمكن حذف سجلها.',{exact:true}).waitFor();assert.equal(deleteCalls,1);assert.equal(destinationDeleted,false);
 deleteBlocked=false;await page.getByRole('button',{name:'حذف الوسيلة غير المستخدمة',exact:true}).click();await removal.waitFor();await removal.getByRole('checkbox').check();await removal.getByRole('button',{name:'تأكيد الحذف',exact:true}).click();await page.getByText('تم حذف وسيلة الدفع غير المستخدمة.',{exact:true}).waitFor();assert.equal(deleteCalls,2);assert.equal(destinationDeleted,true);
 destinationDeleted=false;
 // Campaign list must not block the authorized shell or preload editor-only regions.
 const campaignReadsBefore=moduleRequests,regionReadsBefore=promotionRegionReads;
 heldModule='/rest/v1/promotion_campaigns';moduleGate=new Promise(resolve=>{releaseModule=resolve});
 await page.goto(base+'/promotions?archived=true',{waitUntil:'commit'});
 await until(()=>moduleRequests>campaignReadsBefore,'Held promotion list');
 await page.locator('header.admin-header').getByRole('heading',{name:'العروض والكوبونات',exact:true}).waitFor();
 await page.getByRole('status',{name:'جارٍ تحميل المحتوى'}).waitFor();
 assert.ok(await page.getByRole('navigation',{name:'التنقل السريع'}).isVisible(),'Promotion shell remains interactive');
 heldModule='';releaseModule();
 await page.getByText('QA archived campaign',{exact:true}).waitFor();
 assert.equal(promotionRegionReads,regionReadsBefore,'Campaign list does not fetch pricing regions');
 await page.getByText('QA archived campaign',{exact:true}).waitFor();
 await page.getByRole('checkbox',{name:/تأكيد استعادة الحملة كمسودة/}).check();
 await page.getByRole('button',{name:'استعادة المسودة',exact:true}).click();
 await page.getByText('تمت استعادة الحملة كمسودة. راجعها واعتمدها من جديد قبل تطبيق الخصم.',{exact:true}).waitFor();
 assert.equal(restoreCalls,1);assert.equal(qaCampaign.archived,false);assert.equal(qaCampaign.preview_enabled,false);
 await page.goto(base+'/promotions?archived=true',{waitUntil:'domcontentloaded'});
 await page.getByText('لا توجد حملات في هذه الصفحة.',{exact:true}).waitFor();
 assert.equal(referralSummaryCalls,0,'Referral report is loaded on demand');
 await page.getByRole('link',{name:'عرض تقرير الإحالات',exact:true}).click();
 await page.getByText('عملاء استلموا طلباً',{exact:true}).waitFor();
 assert.equal(await page.getByText('عملاء استلموا طلباً',{exact:true}).locator('..').locator('strong').textContent(),'3');
 assert.equal(referralSummaryCalls,1);
 await page.getByRole('link',{name:'إغلاق التقرير',exact:true}).click();
 await page.getByRole('link',{name:'عرض تقرير الإحالات',exact:true}).waitFor();
 qaCampaign.preview_enabled=true;qaCampaign.preview_approved_by=qaUser.id;qaCampaign.preview_approved_at='2026-12-08T00:00:00Z';
 await page.goto(base+'/promotions',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'اعتماد الكوبون',exact:true}).click();
 const approveCoupon=page.getByRole('dialog',{name:'اعتماد الكوبون',exact:true});await approveCoupon.waitFor();
 assert.equal(couponLiveWrites,0,'Opening coupon approval must not mutate');
 await approveCoupon.getByRole('checkbox',{name:/تأكيد اعتماد الكوبون الفعلي/}).check();
 await approveCoupon.getByRole('button',{name:'اعتماد الكوبون',exact:true}).click();
 await page.getByText(/معتمد للتطبيق ضمن الفترة/).waitFor();assert.equal(couponLiveWrites,1);assert.equal(couponLive,true);
 await page.getByRole('button',{name:'إيقاف الكوبون',exact:true}).click();
 const stopCoupon=page.getByRole('dialog',{name:'إيقاف الكوبون',exact:true});await stopCoupon.waitFor();
 assert.equal(couponLiveWrites,1,'Opening coupon stop dialog must not mutate');
 await stopCoupon.getByRole('checkbox',{name:/تأكيد إيقاف الكوبون الفعلي/}).check();
 await stopCoupon.getByRole('button',{name:'إيقاف الكوبون',exact:true}).click();
 await page.getByRole('button',{name:'اعتماد الكوبون',exact:true}).waitFor();assert.equal(couponLiveWrites,2);assert.equal(couponLive,false);
 const beforeCampaignEditorRegions=promotionRegionReads;
 await page.goto(base+'/promotions?new=1',{waitUntil:'domcontentloaded'});
 const newCampaignDialog=page.getByRole('dialog',{name:'إضافة حملة'});await newCampaignDialog.waitFor();
 assert.ok(promotionRegionReads>beforeCampaignEditorRegions,'Campaign editor loads regions on demand');
 const generatedCode=newCampaignDialog.locator('input[name=code]');const firstCode=await generatedCode.inputValue();assert.match(firstCode,/^OB-[A-F0-9]{12}$/);
 await newCampaignDialog.getByRole('button',{name:'توليد رمز',exact:true}).click();await until(async()=>await generatedCode.inputValue()!==firstCode,'Regenerated coupon code');assert.match(await generatedCode.inputValue(),/^OB-[A-F0-9]{12}$/);
 const startDate=await newCampaignDialog.locator('input[name=starts_at]').inputValue(),endDate=await newCampaignDialog.locator('input[name=ends_at]').inputValue();assert.equal(Date.parse(endDate+':00+03:00')-Date.parse(startDate+':00+03:00'),7*86400000);
 await newCampaignDialog.locator('select[name=kind]').selectOption('free_delivery');assert.equal(await newCampaignDialog.locator('input[name=amount]').getAttribute('type'),'hidden');assert.equal(await newCampaignDialog.locator('input[name=amount]').inputValue(),'0');
 await newCampaignDialog.locator('select[name=kind]').selectOption('percentage');assert.equal(await newCampaignDialog.locator('input[name=amount]').getAttribute('max'),'100');
 groupFixture=true;
 await page.goto(base+'/promotions?edit='+qaCampaign.id,{waitUntil:'domcontentloaded'});
 const groupDialog=page.getByRole('dialog',{name:'تعديل الحملة'});await groupDialog.waitFor();
 await groupDialog.getByLabel('بحث منتجات المجموعة',{exact:true}).fill('مجموعة');
 await groupDialog.getByRole('button',{name:'بحث عن منتجات المجموعة',exact:true}).click();
 await groupDialog.getByText('منتج مجموعة أ / متغير أ · QA-GROUP-A',{exact:true}).waitFor();
 await groupDialog.getByRole('button',{name:'إضافة',exact:true}).nth(0).click();
 assert.equal(await groupDialog.getByRole('button',{name:'إضافة',exact:true}).nth(0).isDisabled(),true);
 await groupDialog.getByRole('button',{name:'إضافة',exact:true}).nth(1).click();
 await groupDialog.getByLabel('الحد الأدنى للكمية 1',{exact:true}).fill('2');
 await groupDialog.getByRole('button',{name:'حفظ المسودة',exact:true}).click();
 await page.getByText('تم حفظ الحملة.',{exact:true}).waitFor();
 assert.equal(groupWrites,1);assert.deepEqual(qaCampaign.group_requirements,[{variant_id:groupOptions[0].id,quantity:2},{variant_id:groupOptions[1].id,quantity:1}]);
 await page.goto(base+'/promotions?edit='+qaCampaign.id,{waitUntil:'domcontentloaded'});await groupDialog.waitFor();
 assert.equal(await groupDialog.getByLabel('الحد الأدنى للكمية 1',{exact:true}).inputValue(),'2');
 await groupDialog.getByRole('button',{name:'إزالة العنصر 2',exact:true}).click();await groupDialog.getByRole('alert').getByText(/أضف متغيراً آخر/).waitFor();
 await groupDialog.getByRole('button',{name:'إزالة العنصر 1',exact:true}).click();
 await groupDialog.getByRole('button',{name:'حفظ المسودة',exact:true}).click();await page.getByText('تم حفظ الحملة.',{exact:true}).waitFor();
 assert.equal(groupWrites,2);assert.deepEqual(qaCampaign.group_requirements,[]);
 const readsBeforeGroupDenial=groupLookupReads;membershipRole='sales';
 assert.equal((await page.request.get(base+'/promotions/group-lookup?kind=variant&field=product&q=&page=0')).status(),403);assert.equal(groupLookupReads,readsBeforeGroupDenial);
 membershipRole='owner';groupFixture=false;
 qaOrders.push(qaOrder(fixtureId(92),'delivered','QA valid replacement','777111222'),qaOrder(fixtureId(93),'delivered','QA rejected replacement','777111222'),{...qaOrder(fixtureId(94),'delivered','QA unrelated replacement','777999999'),customer_id:fixtureId(999)});
 await page.goto(base+'/returns?view=exchange',{waitUntil:'domcontentloaded'});
 await page.getByText('البديل المطلوب: QA replacement',{exact:true}).waitFor();
 await page.getByRole('link',{name:'اختيار الطلب البديل',exact:true}).click();await page.getByText('الطلبات المسلّمة لنفس العميل',{exact:true}).waitFor();assert.equal(await page.getByText(/QA unrelated replacement/).count(),0);await page.getByRole('radio',{name:/QA rejected replacement/}).check();
 await page.getByRole('checkbox',{name:'تأكيد مطابقة الطلب البديل'}).check();
 await page.getByRole('button',{name:'ربط الطلب وإكمال الاستبدال',exact:true}).click();
 await page.getByText('الطلب البديل غير مؤهل للربط. اختر طلباً مسلّماً صالحاً لنفس العميل.',{exact:true}).waitFor();
 assert.equal(exchangeLinkCalls,1);assert.equal(qaExchange.status,'awaiting_replacement');
 await page.getByRole('link',{name:'اختيار الطلب البديل',exact:true}).click();await page.getByRole('radio',{name:/QA valid replacement/}).check();
 await page.getByRole('checkbox',{name:'تأكيد مطابقة الطلب البديل'}).check();
 await page.getByRole('button',{name:'ربط الطلب وإكمال الاستبدال',exact:true}).click();
 await page.getByRole('link',{name:'الطلب البديل',exact:true}).waitFor();
 assert.equal(exchangeLinkCalls,2);assert.equal(qaExchange.status,'completed');qaOrders.splice(2);
 await page.goto(base+'/account-requests',{waitUntil:'domcontentloaded'});
 await page.getByText(qaDeletion.email,{exact:true}).waitFor();
 await page.getByText('طلبات مرتبطة',{exact:true}).waitFor();
 await page.getByText('حجوزات مرتبطة',{exact:true}).waitFor();
 await page.getByRole('button',{name:'بدء المراجعة',exact:true}).click();
 const privacyReview=page.getByRole('dialog',{name:'بدء المراجعة',exact:true});await privacyReview.waitFor();
 assert.equal(deletionReviews,0,'Opening the review dialog must not mutate the request');
 await privacyReview.getByRole('checkbox',{name:/أؤكد بدء المراجعة فقط/}).check();
 await privacyReview.getByRole('button',{name:'بدء المراجعة',exact:true}).click();
 await page.getByText('تم تسجيل بدء المراجعة.',{exact:true}).waitFor();assert.equal(deletionReviews,1);
 await page.getByText('قيد المراجعة',{exact:true}).waitFor();
 await page.getByRole('link',{name:'فحص البيانات المرتبطة',exact:true}).click();await page.getByText('الطلبات والسجلات المرتبطة: توجد بيانات',{exact:true}).waitFor();await page.getByText('استخدامات الكوبونات: لم تُوجد بيانات ضمن الفحص',{exact:true}).waitFor();
 membershipRole='sales';await page.goto(base+'/account-requests',{waitUntil:'domcontentloaded'});await page.waitForURL(base+'/');assert.equal(deletionReviews,1);membershipRole='owner';
 await page.goto(base+'/content/information?slug=privacy',{waitUntil:'domcontentloaded'});
 await page.getByLabel('عنوان الصفحة',{exact:true}).fill('QA privacy');
 await page.getByLabel('محتوى الصفحة',{exact:true}).fill('QA draft body');
 await page.getByRole('button',{name:'حفظ المسودة',exact:true}).click();
 await page.getByText('غير منشورة',{exact:true}).waitFor();assert.equal(informationWrites,1);assert.equal(qaInformation.published_revision,null);
 await page.getByRole('checkbox',{name:/أؤكد مراجعة محتوى الصفحة/}).check();
 await page.getByRole('button',{name:'نشر المسودة',exact:true}).click();
 await page.getByText('النسخة الحالية منشورة',{exact:true}).waitFor();assert.equal(informationWrites,2);
 await page.getByRole('checkbox',{name:/أؤكد مراجعة محتوى الصفحة/}).check();
 await page.getByRole('button',{name:'إيقاف النشر',exact:true}).click();
 await page.getByText('غير منشورة',{exact:true}).waitFor();assert.equal(informationWrites,3);assert.equal(qaInformation.body,'QA draft body');
 shelfFixture=true;
 await page.goto(base+'/content/sections?slot=1',{waitUntil:'domcontentloaded'});
 await page.getByLabel('عنوان القسم',{exact:true}).fill('QA managed shelf');
 await page.getByLabel('التصنيف',{exact:true}).selectOption(qaCategory.id);
 await page.getByRole('checkbox',{name:/أؤكد إعدادات القسم/}).check();
 await page.getByRole('button',{name:'حفظ القسم',exact:true}).click();
 // Wait for the freshly rendered server revision, not an existing button or a reused success notice.
 const waitForShelfRevision=async writes=>{await page.locator(`form:has(input[name="action"][value="save"]) input[name="revision"][value="${fixtureId(102+writes)}"]`).waitFor({state:'attached'});await page.getByText('تم حفظ القسم.',{exact:true}).waitFor();assert.equal(shelfWrites,writes);};
 await waitForShelfRevision(1);assert.equal(qaShelf.active,false);
 await page.getByLabel('حالة النشر',{exact:true}).selectOption('true');
 await page.getByRole('checkbox',{name:/أؤكد إعدادات القسم/}).check();
 await page.getByRole('button',{name:'حفظ القسم',exact:true}).click();
 await waitForShelfRevision(2);
 await page.getByRole('button',{name:'حذف القسم',exact:true}).click();const shelfBlocked=page.getByRole('dialog',{name:'حذف القسم'});await shelfBlocked.getByRole('alert').waitFor();assert.equal(await shelfBlocked.getByRole('button',{name:'تأكيد الحذف',exact:true}).count(),0);await shelfBlocked.getByRole('button',{name:'رجوع',exact:true}).click();
 assert.equal(shelfWrites,2);assert.equal(qaShelf.active,true);
 await page.getByLabel('حالة النشر',{exact:true}).selectOption('false');
 await page.getByRole('checkbox',{name:/أؤكد إعدادات القسم/}).check();
 await page.getByRole('button',{name:'حفظ القسم',exact:true}).click();
 await waitForShelfRevision(3);assert.equal(qaShelf.active,false);
 await page.getByRole('button',{name:'حذف القسم',exact:true}).click();const shelfRemove=page.getByRole('dialog',{name:'حذف القسم'});await shelfRemove.getByRole('checkbox').check();await shelfRemove.getByRole('button',{name:'تأكيد الحذف',exact:true}).click();
 const emptyShelf=page.getByRole('navigation',{name:'ترتيب الأقسام'}).locator('a[href="/content/sections?slot=1"]');await emptyShelf.getByText('فارغ',{exact:true}).first().waitFor();assert.equal(await emptyShelf.getAttribute('aria-current'),'page');assert.equal(await page.getByLabel('عنوان القسم',{exact:true}).inputValue(),'');assert.equal(await page.getByRole('button',{name:'حذف القسم',exact:true}).count(),0);assert.equal(shelfWrites,4);assert.equal(qaShelf,null);
 shelfFixture=false;
 manualFixture=true;
 // The cashier and manual order share the approved product and quantity UI.
 // Exercise the POS basket without submitting a financial transaction.
 await page.goto(base+'/orders/pos/new',{waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:'بيع جديد',exact:true}).waitFor();
 await page.getByRole('textbox',{name:'البحث عن المنتج',exact:true,disabled:false}).fill('QA manual');
 await page.getByRole('button',{name:'بحث',exact:true}).click();
 await page.getByRole('button',{name:'إضافة للسلة',exact:true}).click();
 const cashierBasket=page.locator('[data-slot=sale-basket]');
 await cashierBasket.getByText('QA manual product',{exact:true}).waitFor();
 await cashierBasket.getByRole('button',{name:/^زيادة كمية QA manual product /}).click();
 await cashierBasket.getByText('1 أصناف · 2 قطع',{exact:true}).waitFor();
 await cashierBasket.getByRole('button',{name:/^إنقاص كمية QA manual product /}).click();
 await cashierBasket.getByText('1 أصناف · 1 قطع',{exact:true}).waitFor();
 assert.ok(await page.getByRole('button',{name:'تسعير السلة والتحقق من المخزون',exact:true}).isEnabled());
 assert.equal(await page.getByRole('button',{name:'تأكيد البيع وإصدار الإيصال',exact:true}).count(),0,'No posting before authoritative quote');
 const salesViewport=page.viewportSize();
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Cashier viewport '+width);
  await page.screenshot({path:join(output,'cashier-'+width+'.png')});
 }
 if(salesViewport)await page.setViewportSize(salesViewport);
 await page.goto(base+'/orders/manual/new',{waitUntil:'domcontentloaded'});
 await page.getByLabel('مصدر الطلب',{exact:true}).selectOption('whatsapp');
 await page.getByLabel('اسم المستلم',{exact:true}).fill('QA manual recipient');
 await page.getByLabel('رقم الهاتف',{exact:true}).fill('777222333');
 await page.getByLabel('منطقة التوصيل',{exact:true}).selectOption(fixtureId(34));
 await page.getByLabel('العنوان بالتفصيل',{exact:true}).fill('QA manual address');
 await page.getByLabel('بحث المنتجات',{exact:true}).fill('QA manual');
 await page.getByRole('button',{name:'بحث',exact:true}).click();
 await page.getByRole('button',{name:'إضافة',exact:true}).click();
 const manualBasket=page.locator('[data-slot=sale-basket]');
 await manualBasket.getByText('QA manual product',{exact:true}).waitFor();
 await manualBasket.getByRole('button',{name:/^زيادة كمية QA manual product /}).click();
 await manualBasket.getByText('1 أصناف · 2 قطع',{exact:true}).waitFor();
 await manualBasket.getByRole('button',{name:/^إنقاص كمية QA manual product /}).click();
 await manualBasket.getByText('1 أصناف · 1 قطع',{exact:true}).waitFor();
 await page.getByLabel('طريقة الدفع',{exact:true}).selectOption('transfer');
 await page.getByLabel('حساب التحويل',{exact:true}).selectOption(qaPayment.id);
 await manualBasket.getByText('QA manual product',{exact:true}).waitFor();
 await page.getByLabel('طريقة الدفع',{exact:true}).selectOption('cash');
 await manualBasket.getByText('QA manual product',{exact:true}).waitFor();
 await page.getByRole('button',{name:'احتساب السعر ورسوم التوصيل',exact:true}).click();
 await page.getByRole('checkbox',{name:/راجعت البيانات وأكدت الطلب/}).check();
 await page.getByRole('button',{name:'إنشاء الطلب وحجز المخزون',exact:true}).click();
 await page.getByText('توجد عملية غير مؤكدة. لا تعِد إدخال الطلب بمعرف جديد.',{exact:true}).waitFor();
 await page.getByText('لم تتأكد نتيجة التسجيل. تحقق من الطلب أو أعد المحاولة بالمرجع نفسه.',{exact:true}).waitFor();assert.equal(manualAttempts,1);
 await page.reload();await page.getByRole('button',{name:'إعادة المحاولة بالمرجع نفسه',exact:true}).click();
 await page.getByRole('heading',{name:'تم إنشاء الطلب وحجز المخزون',exact:true}).waitFor();assert.equal(manualAttempts,2);
 assert.equal(await page.getByRole('link',{name:'عرض الطلب',exact:true}).getAttribute('href'),'/orders?order='+manualSaved.p_id);
 await page.goto(base+'/orders/manual/new',{waitUntil:'domcontentloaded'});
 await page.getByLabel('طريقة الدفع',{exact:true}).selectOption('transfer');
 await page.getByLabel('حساب التحويل',{exact:true}).selectOption(qaPayment.id);
 await page.getByLabel('اسم المستلم',{exact:true}).fill('QA transfer recipient');
 await page.getByLabel('رقم الهاتف',{exact:true}).fill('777222333');
 await page.getByLabel('منطقة التوصيل',{exact:true}).selectOption(fixtureId(34));
 await page.getByLabel('العنوان بالتفصيل',{exact:true}).fill('QA transfer address');
 await page.getByLabel('بحث المنتجات',{exact:true}).fill('QA manual');
 await page.getByRole('button',{name:'بحث',exact:true}).click();
 await page.getByRole('button',{name:'إضافة',exact:true}).click();
 await page.getByRole('button',{name:'احتساب السعر ورسوم التوصيل',exact:true}).click();
 await page.getByRole('checkbox',{name:/راجعت البيانات وأكدت الطلب/}).check();
 await page.getByRole('button',{name:'إنشاء الطلب وحجز المخزون',exact:true}).click();
 await page.getByRole('heading',{name:'تم إنشاء الطلب وحجز المخزون',exact:true}).waitFor();
 await page.goto(base+'/orders/manual/receipt/'+manualTransfer.p_id,{waitUntil:'domcontentloaded'});
 const receiptInput=page.locator('input[name=receipt]:enabled');
 await receiptInput.setInputFiles({name:'empty.png',mimeType:'image/png',buffer:Buffer.alloc(0)});
 await page.getByText('الصورة فارغة. اختر صورة أخرى.',{exact:true}).waitFor();
 assert.ok(await page.getByRole('button',{name:'إرسال للمراجعة',exact:true}).isDisabled());
 assert.equal(manualUploads,0);
 await receiptInput.setInputFiles({name:'receipt.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lfsAAAAASUVORK5CYII=','base64')});
 await page.getByLabel('رقم مرجع الحوالة',{exact:true}).fill('QA-TRANSFER-1');
 await page.getByRole('button',{name:'إرسال للمراجعة',exact:true}).click();
 await page.getByText('تم إرسال الإيصال للمراجعة.',{exact:true}).waitFor();
 assert.equal(manualUploads,1);assert.equal(manualSubmits,1);
 manualFixture=false;
 reportFixture=true;
 const period='&from=2026-12-01&to=2026-12-07';
 await page.goto(base+'/reports?from=2026-12-01&to=2026-12-07',{waitUntil:'domcontentloaded'});
 await page.getByRole('link',{name:'تصدير الطلبات CSV',exact:true}).waitFor();
 const quickPeriods=page.getByRole('navigation',{name:'فترات التقرير السريعة'});assert.equal(await quickPeriods.getByRole('link').count(),5);assert.match(await quickPeriods.getByRole('link',{name:'اليوم',exact:true}).getAttribute('href'),/from=(\d{4}-\d{2}-\d{2})&to=\1$/);
 await page.getByRole('link',{name:'تصدير التقرير المالي CSV',exact:true}).waitFor();
 await page.getByText('صافي الربح',{exact:true}).waitFor();
 await page.getByText('تكلفة البضاعة المباعة',{exact:true}).waitFor();
 const orderExport=await page.request.get(base+'/reports/export?kind=orders'+period);
 assert.equal(orderExport.status(),200);assert.match(orderExport.headers()['cache-control'],/no-store/);assert.match(orderExport.headers()['content-disposition'],/overback-orders-2026-12-01-2026-12-07.csv/);
 const orderCsv=await orderExport.text();assert.match(orderCsv,/"YER".*,2,5000/);assert.match(orderCsv,/"SAR".*,1,94\.25/);
 await page.getByRole('link',{name:'تصدير ملخص الطلبات CSV',exact:true}).waitFor();const summaryExport=await page.request.get(base+'/reports/export?kind=order-summary'+period);assert.equal(summaryExport.status(),200);assert.match(summaryExport.headers()['cache-control'],/no-store/);const summaryCsv=await summaryExport.text();assert.ok(summaryCsv.includes('"YER",2,2,0,0,2,0,5000.00,5000.00,0.00'));assert.ok(summaryCsv.includes('"SAR",1,1,0,0,0,1,94.25,94.25,0.00'));
 const financeExport=await page.request.get(base+'/reports/export?kind=finance'+period);assert.equal(financeExport.status(),200);const financeCsv=await financeExport.text();assert.ok(financeCsv.includes('"\'=QA formula"'));assert.ok(financeCsv.includes('5000.123456'));assert.ok(financeCsv.includes('-5000.123456'));
 reportUnbalanced=true;const invalidLedger=await page.request.get(base+'/reports/export?kind=finance'+period);assert.equal(invalidLedger.status(),409);reportUnbalanced=false;
 duplicateGroup=true;
 for(const kind of ['orders','order-summary'])assert.equal((await page.request.get(base+'/reports/export?kind='+kind+period)).status(),503);
 duplicateGroup=false;
 const annual='&from=2024-01-01&to=2024-12-31';
 membershipRole='accountant';
 const inputFrom=page.locator('input[name=from]'),inputTo=page.locator('input[name=to]');
 await inputFrom.fill('2024-01-01');await inputTo.fill('2024-12-31');
 await page.getByRole('button',{name:'عرض التقرير',exact:true}).click();
 await page.getByText(/يظهر التقرير المالي فقط/).waitFor();
 const annualExport=page.getByRole('link',{name:'تصدير التقرير المالي CSV',exact:true});
 await annualExport.waitFor();
 assert.equal(await annualExport.getAttribute('href'),'/reports/export?kind=finance'+annual);
 assert.equal(await page.getByRole('link',{name:'تصدير الطلبات CSV',exact:true}).count(),0);
 assert.equal((await page.request.get(base+'/reports/export?kind=finance'+annual)).status(),200);
 for(const colorScheme of ['light','dark']){
  await page.emulateMedia({colorScheme});await page.locator('html.'+colorScheme).waitFor();
  for(const width of [320,360,390,768,1440]){
   await page.setViewportSize({width,height:844});
   await page.evaluate(()=>document.fonts.ready);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Reports overflow '+width);
   if(width===390||width===1440)await page.screenshot({path:join(output,'finance-'+colorScheme+'-'+width+'.png'),fullPage:true});
  }
 }
 await page.emulateMedia({colorScheme:'light'});await page.setViewportSize({width:390,height:844});
 const previousReads=reportReads;
 for(const invalid of ['orders'+annual,'order-summary'+annual,'finance&from=2023-12-31&to=2024-12-31','orders'+period+'&from=2024-01-01','finance'+period+'&kind=orders']){
  assert.equal((await page.request.get(base+'/reports/export?kind='+invalid)).status(),400);
 }
 console.log('PASS separate annual finance and 90-day order ranges, duplicate rejection, RTL reports at five widths in both themes');
 assert.equal((await page.request.get(base+'/reports/export?kind=orders&from=2026-02-30&to=2026-03-01')).status(),400);assert.equal(reportReads,previousReads);
 membershipRole='sales';assert.equal((await page.request.get(base+'/reports/export?kind=finance'+period)).status(),403);assert.equal(reportReads,previousReads);
 membershipRole='owner';reportFixture=false;
 inventoryExportFixture=true;
 const exportBase=base+'/inventory/export?';
 await page.goto(base+'/inventory/alerts?mode=low&days=30&page=0',{waitUntil:'domcontentloaded'});
 await page.getByRole('link',{name:'تصدير الصفحة الحالية CSV',exact:true}).waitFor();
 const threshold=page.getByRole('button',{name:'تعديل حد إعادة الطلب',exact:true});await threshold.click();const thresholdDialog=page.getByRole('dialog',{name:'تعديل حد إعادة الطلب'});await thresholdDialog.waitFor();assert.equal(await thresholdDialog.locator('input[name=threshold]').inputValue(),'5');await page.keyboard.press('Escape');await thresholdDialog.waitFor({state:'hidden'});
 const lowExport=await page.request.get(exportBase+'kind=alerts&mode=low&days=30&page=0');
 assert.equal(lowExport.status(),200);assert.match(lowExport.headers()['cache-control'],/no-store/);
 assert.match(lowExport.headers()['content-disposition'],/overback-inventory-alerts-low-30d-page-1.csv/);
 assert.ok((await lowExport.text()).includes('"QA-INV","\'=QA inventory","قياسي",2,5'));
 const expiryExport=await page.request.get(exportBase+'kind=alerts&mode=expiry&days=30&page=2');
 assert.equal(expiryExport.status(),200);assert.match(expiryExport.headers()['content-disposition'],/page-3.csv/);assert.ok((await expiryExport.text()).includes('"QA-LOT","2026-12-29",2'));
 await page.goto(base+'/inventory/reconciliation?mode=differences&page=0',{waitUntil:'domcontentloaded'});
 await page.getByRole('link',{name:'تصدير الصفحة الحالية CSV',exact:true}).waitFor();
 membershipRole='inventory';
 const reconciliationExport=await page.request.get(exportBase+'kind=reconciliation&mode=differences&page=0');
 assert.equal(reconciliationExport.status(),200);assert.ok((await reconciliationExport.text()).includes(',2,3,2,-1,0'));
 const inventoryReadsBefore=inventoryExportReads;
 assert.equal((await page.request.get(exportBase+'kind=alerts&mode=expiry&days=13&page=0')).status(),400);
 membershipRole='sales';
 assert.equal((await page.request.get(exportBase+'kind=reconciliation&mode=differences&page=0')).status(),403);
 assert.equal(inventoryExportReads,inventoryReadsBefore);
 membershipRole='owner';inventoryExportFixture=false;
 stockMovementFixture=true;
 const movementReport=base+'/inventory/movement-report',movementQuery='from=2026-12-08&to=2026-12-08&kind=damage&page=0';
 await page.goto(movementReport+'?'+movementQuery,{waitUntil:'domcontentloaded'});
 const visibleMovement=page.getByText('منتج حركة / متغير تجريبي',{exact:true}).filter({visible:true});
 await visibleMovement.waitFor();assert.equal(await visibleMovement.count(),1,'Exactly one visible movement record');
 await page.getByRole('link',{name:'تصدير حركات الصفحة CSV',exact:true}).waitFor();
 const movementCsv=await page.request.get(movementReport+'/export?'+movementQuery);
 assert.equal(movementCsv.status(),200);assert.match(movementCsv.headers()['cache-control'],/no-store/);
 const movementText=await movementCsv.text();assert.ok(movementText.includes('-9007199254740993.000001'));assert.ok(movementText.includes('"\'=QA()"'));
 const movementBefore=stockMovementReads;
 assert.equal((await page.request.get(movementReport+'/export?'+movementQuery.replace('kind=damage','kind=unknown'))).status(),400);
 membershipRole='sales';assert.equal((await page.request.get(movementReport+'/export?'+movementQuery)).status(),403);
 assert.equal(stockMovementReads,movementBefore);membershipRole='owner';stockMovementFixture=false;
 inventoryLookupFixture=true;
 await page.setViewportSize({width:390,height:844});
 const assertSingleResponsiveRecords=async(p,width)=>{
  const list=p.locator('.ob-records-list');await list.waitFor();
  const state=await list.evaluate(el=>{
   const table=el.querySelector('table'),rows=[...el.querySelectorAll('[data-record-id]')];
   return {tables:el.querySelectorAll('table').length,ids:rows.map(r=>r.getAttribute('data-record-id')),display:rows[0]?getComputedStyle(rows[0]).display:null,role:table?.getAttribute('role')};
  });
  assert.equal(state.tables,1,'One table at '+width);assert.equal(state.role,'table');
  assert.equal(new Set(state.ids).size,state.ids.length,'No duplicate records at '+width);
  if(state.ids.length)assert.equal(state.display,width<1100?'grid':'table-row','Responsive row geometry at '+width);
 };
 await page.goto(base+'/inventory?tab=balances',{waitUntil:'domcontentloaded'});
 await page.locator('.ob-records-list').getByText('منتج خارج أول ألف / متغير قديم · QA-HISTORIC',{exact:true}).waitFor();
 const balanceRecord=page.locator('.ob-records-list').locator('[data-record-id]').first();assert.equal(await balanceRecord.getByText('المحجوز',{exact:true}).count(),1);assert.equal(await balanceRecord.getByText('متاح مخزنيًا للبيع',{exact:true}).count(),1);
 for(const width of [320,390,1440]){await page.setViewportSize({width,height:844});await assertSingleResponsiveRecords(page,width);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Inventory viewport '+width);await page.screenshot({path:join(output,'inventory-balances-'+width+'.png')});}await page.setViewportSize({width:390,height:844});
 await page.getByRole('button',{name:'أقسام المخزون والمشتريات'}).click();await page.getByRole('menuitem',{name:'الدفعات والجرد',exact:true}).click();await page.getByRole('button',{name:'تعديل بالجرد',exact:true}).first().click();const countDialog=page.getByRole('dialog',{name:'جرد الدفعة أو تسجيل تالف'});await countDialog.waitFor();await countDialog.getByLabel('العملية',{exact:true}).selectOption('damage');await countDialog.getByLabel('كمية التالف',{exact:true}).fill('3');assert.equal(await countDialog.locator('input[name=counted_quantity]').inputValue(),'25');await countDialog.getByLabel('كمية التالف',{exact:true}).fill('29');assert.ok(await countDialog.getByRole('button',{name:'تأكيد الحركة'}).isDisabled());await page.keyboard.press('Escape');await countDialog.waitFor({state:'hidden'});
 assert.ok(inventoryLookupReads.some(r=>r.path.endsWith('catalog_variants')&&r.id==='in.('+variantId+')'));
 await page.goto(base+'/inventory?tab=receipts',{waitUntil:'domcontentloaded'});
 await page.locator('.ob-records-list').getByText(qaSupplier.name_ar,{exact:true}).waitFor();
 assert.ok(inventoryLookupReads.some(r=>r.path.endsWith('purchase_receipts')&&r.order==='received_at.desc,id.asc'));
 assert.ok(inventoryLookupReads.some(r=>r.path.endsWith('inventory_suppliers')&&r.id==='in.('+qaSupplier.id+')'));
 await page.getByRole('button',{name:'تصفية المورد والتاريخ'}).click();const receiptFilter=page.getByRole('dialog',{name:'تصفية المورد والتاريخ'});await receiptFilter.getByLabel('من تاريخ').fill('2026-12-08');await receiptFilter.getByLabel('إلى تاريخ').fill('2026-12-08');await receiptFilter.getByRole('button',{name:'تطبيق التصفية'}).click();await until(()=>inventoryLookupReads.some(r=>r.path.endsWith('purchase_receipts')&&r.received.includes('gte.2026-12-07T21:00:00.000Z')&&r.received.includes('lt.2026-12-08T21:00:00.000Z')),'Receipt date filter uses Aden boundaries');
 await page.goto(base+'/inventory?tab=balances&variant='+variantId,{waitUntil:'domcontentloaded'});
 await page.getByRole('link',{name:'إزالة تصفية الخيار',exact:true}).waitFor();
 assert.ok(inventoryLookupReads.some(r=>r.path.endsWith('inventory_balances')&&r.variant==='eq.'+variantId));
 await page.goto(base+'/inventory?tab=receipts&new=1&variant='+variantId,{waitUntil:'domcontentloaded'});
 assert.equal(await page.getByLabel('متغير المنتج',{exact:true}).inputValue(),variantId);
 assert.match(await page.getByLabel('رقم الدفعة',{exact:true}).inputValue(),/^LOT-/);
 await page.getByLabel('الكمية',{exact:true}).fill('3');
 await page.getByLabel('تكلفة الوحدة بالريال اليمني',{exact:true}).fill('123.4567');
 await until(async()=>await page.locator('[data-slot=purchase-total]').textContent()==='370.3701 ر.ي','Purchase cost 370.3701 ر.ي');
 assert.ok(await page.getByRole('button',{name:'تأكيد استلام المشتريات',exact:true}).isDisabled(),'Receipt needs supplier and reference even with valid quantity and cost');
 await page.getByRole('button',{name:'إضافة بند',exact:true}).click();
 const lotCodes=await page.locator('input[name=lot_code]').evaluateAll(inputs=>inputs.map(input=>input.value));assert.equal(new Set(lotCodes).size,2);
 assert.ok(await page.getByRole('button',{name:'تأكيد استلام المشتريات',exact:true}).isDisabled());
 const receiptLine2=page.locator('[data-slot=purchase-line]').nth(1);
 await receiptLine2.getByLabel('الكمية',{exact:true}).fill('2');
 await receiptLine2.getByLabel('تكلفة الوحدة بالريال اليمني',{exact:true}).fill('50.125');
 await until(async()=>await page.locator('[data-slot=purchase-total]').textContent()==='470.6201 ر.ي','Purchase cost 470.6201 ر.ي');
 assert.equal(await page.getByLabel('متغير المنتج',{exact:true}).nth(1).inputValue(),'');
 assert.equal(await page.getByLabel('متغير المنتج',{exact:true}).first().inputValue(),variantId);
 await page.goto(base+'/inventory?tab=receipts&new=1&variant=invalid',{waitUntil:'domcontentloaded'});
 await page.getByText('الخيار المحدد غير متاح أو تعذر التحقق منه.',{exact:false}).waitFor();
 assert.equal(await page.getByRole('button',{name:'تأكيد استلام المشتريات',exact:true}).count(),0);
 inventoryLookupEmpty=true;const lookupsBefore=inventoryLookupReads.filter(r=>r.path.endsWith('catalog_variants')).length;
 await page.goto(base+'/inventory?tab=balances&page=1',{waitUntil:'domcontentloaded'});
 await page.getByText('لا توجد سجلات محفوظة حتى الآن.',{exact:true}).waitFor();
 assert.equal(inventoryLookupReads.filter(r=>r.path.endsWith('catalog_variants')).length,lookupsBefore);
 receiptSearchFixture=true;
 await page.goto(base+'/inventory?tab=receipts&new=1',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'بحث عن المورد',exact:true}).click();
 await page.getByLabel('المورد',{exact:true}).selectOption(qaSupplier.id);
 await page.getByLabel('بحث متغير المنتج',{exact:true}).fill('منتج');
 await page.getByRole('button',{name:'بحث عن متغير المنتج',exact:true}).click();
 await page.getByLabel('متغير المنتج',{exact:true}).selectOption(fixtureId(200));
 await page.getByRole('button',{name:'التالي',exact:true}).last().click();
 await page.getByLabel('متغير المنتج',{exact:true}).locator('option[value="'+fixtureId(230)+'"]').waitFor({state:'attached'});
 assert.equal(await page.getByLabel('متغير المنتج',{exact:true}).inputValue(),fixtureId(200));
 await page.getByLabel('طريقة البحث عن متغير المنتج',{exact:true}).selectOption('barcode');
 await page.getByLabel('بحث متغير المنتج',{exact:true}).fill('00123');
 await page.getByRole('button',{name:'بحث عن متغير المنتج',exact:true}).click();
 await page.getByLabel('متغير المنتج',{exact:true}).selectOption(variantId);
 assert.equal(await page.getByLabel('المورد',{exact:true}).inputValue(),qaSupplier.id);
 const countBefore=receiptSearchReads.length;
 assert.equal((await page.request.get(base+'/inventory/receipt-lookup?kind=variant&field=sku&page=0')).status(),400);
 membershipRole='sales';assert.equal((await page.request.get(base+'/inventory/receipt-lookup?kind=supplier&field=name&page=0')).status(),403);
 assert.equal(receiptSearchReads.length,countBefore);membershipRole='owner';
 await assertReceiptRetry(page);
 // Purchase order creation must reuse bounded search, not preload all suppliers/variants.
 const beforePlanLookup=receiptSearchReads.length,beforePlanBulk=inventoryLookupReads.length;
 await page.goto(base+'/inventory/purchase-plans?new=1',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'حفظ أمر شراء مسودة',exact:true}).waitFor();
 assert.equal(receiptSearchReads.length,beforePlanLookup);assert.equal(inventoryLookupReads.length,beforePlanBulk);
 await page.getByRole('button',{name:'بحث عن المورد',exact:true}).click();
 await page.getByLabel('المورد',{exact:true}).selectOption(qaSupplier.id);
 await page.getByLabel('طريقة البحث عن متغير المنتج للبند 1',{exact:true}).selectOption('barcode');
 await page.getByLabel('بحث متغير المنتج للبند 1',{exact:true}).fill('00123');
 await page.getByRole('button',{name:'بحث عن متغير المنتج للبند 1',exact:true}).click();
 await page.getByLabel('متغير المنتج للبند 1',{exact:true}).selectOption(variantId);
 assert.equal(await page.getByLabel('المورد',{exact:true}).inputValue(),qaSupplier.id);
 assert.ok(receiptSearchReads.length>=beforePlanLookup+2);
 await page.getByRole('button',{name:'إضافة بند',exact:true}).click();
 await page.getByLabel('متغير المنتج للبند 2',{exact:true}).waitFor();
 assert.equal(await page.getByLabel('متغير المنتج للبند 1',{exact:true}).inputValue(),variantId);
 const firstPlanLine=page.locator('[data-slot=purchase-line]').first();
 await firstPlanLine.getByLabel('الكمية',{exact:true}).fill('5');
 await firstPlanLine.getByLabel('تكلفة الوحدة المتوقعة (ر.ي)',{exact:true}).fill('10.005');
 const secondPlanLine=page.locator('[data-slot=purchase-line]').nth(1);
 await secondPlanLine.getByLabel('طريقة البحث عن متغير المنتج للبند 2',{exact:true}).selectOption('barcode');
 await secondPlanLine.getByLabel('بحث متغير المنتج للبند 2',{exact:true}).fill('00123');
 await secondPlanLine.getByRole('button',{name:'بحث عن متغير المنتج للبند 2',exact:true}).click();
 await secondPlanLine.getByLabel('متغير المنتج للبند 2',{exact:true}).selectOption(variantId);
 await secondPlanLine.getByLabel('الكمية',{exact:true}).fill('1');
 await secondPlanLine.getByLabel('تكلفة الوحدة المتوقعة (ر.ي)',{exact:true}).fill('10');
 await page.getByText('الخيار نفسه مكرر. اجمع الكميات في بند واحد أو اختر خيارًا مختلفًا.',{exact:true}).waitFor();
 assert.ok(await page.getByRole('button',{name:'حفظ أمر شراء مسودة',exact:true}).isDisabled(),'Do not submit duplicate variants');
 await page.getByRole('button',{name:'إزالة البند 2',exact:true}).click();
 assert.ok(await page.getByRole('button',{name:'حفظ أمر شراء مسودة',exact:true}).isEnabled(),'Removing duplicate restores valid plan');
 await until(async()=>await page.locator('[data-slot=purchase-total]').textContent()==='50.025 ر.ي','Purchase cost 50.025 ر.ي');
 await page.screenshot({path:join(output,'purchase-plan-create-390.png')});
 receiptSearchFixture=false;inventoryLookupFixture=false;
 // Core catalog visibility and staff edit use only isolated loopback rows.
 lifecycleFixture=true;
 await page.setViewportSize({width:390,height:844});
 await page.goto(base+'/catalog?section=products',{waitUntil:'domcontentloaded'});
 const record=page.locator('.ob-records-list');
 // Validate the visible geometry, not only document overflow, before exercising data actions.
 const catalogRegion=page.getByRole('region',{name:'سجلات الكتالوج'});
 const toolbar=catalogRegion.locator('.ob-page-toolbar').first();
 await toolbar.waitFor();
 assert.equal(await toolbar.locator('h2').count(),0,'Products should have one page heading');
 await page.getByRole('heading',{level:1,name:'المنتجات',exact:true}).waitFor();
 await record.locator('[data-record-id]').first().waitFor();
 for(const colorScheme of ['dark','light']){
  await page.emulateMedia({colorScheme});
  await page.locator('html.'+colorScheme).waitFor();
  for(const width of [320,360,390,768,1440]){
   await page.setViewportSize({width,height:844});
   await assertSingleResponsiveRecords(page,width);
   const g=await toolbar.evaluate(el=>{
    const title=el.querySelector('.ob-page-toolbar-title p').getBoundingClientRect();
    const actions=el.querySelector('.ob-page-toolbar-actions').getBoundingClientRect();
    const area=document.querySelector('.ob-catalog-nav').getBoundingClientRect();
    const list=document.querySelector('.ob-records-list').getBoundingClientRect();
    const row=document.querySelector('.ob-records-list [data-record-id]').getBoundingClientRect();
    return {height:el.getBoundingClientRect().height,titleWidth:title.width,titleHeight:title.height,
     overlap:Math.min(title.right,actions.right)-Math.max(title.left,actions.left),
     scroll:document.documentElement.scrollWidth,viewport:innerWidth,dir:document.documentElement.dir,
     area:area.width,list:list.width,firstBottom:row.bottom+scrollY};
   });
   const details=colorScheme+' '+width+' '+JSON.stringify(g);
   assert.ok(g.height<=110&&g.titleWidth>=65&&g.titleHeight<=52&&g.overlap<=1&&g.scroll<=g.viewport+1,'Catalog header geometry '+details);
   assert.equal(g.dir,'rtl');
   assert.ok(g.list>=g.area-4,'Catalog list uses available width '+details);
   assert.ok(g.firstBottom<=760,'First record fits above bottom navigation '+details);
   await page.screenshot({path:join(output,'catalog-products-'+(colorScheme==='dark'?'dark-':'')+width+'.png')});
  }
 }
 await page.setViewportSize({width:390,height:844});
 await page.getByLabel('بحث في السجلات',{exact:true}).fill('00123');
 await page.getByRole('button',{name:'بحث',exact:true}).click();
 await page.waitForURL(/q=00123/);await record.getByText(qaProduct.name_ar,{exact:true}).waitFor();
 assert.ok(catalogCodeReads.some(q=>q.barcode==='eq.00123'));
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Catalog search mobile overflow');
 await page.getByLabel('بحث في السجلات',{exact:true}).fill('QA-HISTORIC');
 await page.waitForURL(/q=QA-HISTORIC/);await record.getByText(qaProduct.name_ar,{exact:true}).waitFor();assert.ok(await page.getByLabel('بحث في السجلات',{exact:true}).evaluate(el=>document.activeElement===el),'Debounced search preserves input focus');
 assert.ok(catalogCodeReads.some(q=>q.sku==='eq.QA-HISTORIC'));
 await page.getByLabel('بحث في السجلات',{exact:true}).fill('UNKNOWN-CODE');
 await page.getByRole('button',{name:'بحث',exact:true}).click();
 await page.getByText('لا توجد نتائج مطابقة',{exact:true}).waitFor();assert.equal(await record.locator('[data-record-id]').count(),0);
 await page.goto(base+'/catalog?section=products',{waitUntil:'domcontentloaded'});
 await record.getByText(qaProduct.name_ar,{exact:true}).waitFor();
 // Mobile density is a release requirement: one list surface, not a stack of full record cards.
 const compactRows=record.locator('[data-record-id]');
 assert.equal(await record.getByRole('table').count(),1,'One shared semantic records table');
 const compactProduct=compactRows.filter({has:page.getByRole('heading',{name:qaProduct.name_ar,exact:true})});
 assert.equal(await compactProduct.count(),1,'One mobile product row');
 const compactGeometry=await compactProduct.evaluate(el=>({height:el.getBoundingClientRect().height,fields:el.querySelectorAll('.ob-record-field').length,buttons:el.querySelectorAll('button').length,linkHeight:el.querySelector('a')?.getBoundingClientRect().height??0}));
 assert.ok(compactGeometry.height<=180&&compactGeometry.fields>=2&&compactGeometry.buttons===1&&compactGeometry.linkHeight>=44,'Compact product row preserves fields and one action menu: '+JSON.stringify(compactGeometry));
 await page.screenshot({path:join(output,'catalog-compact-list-390.png')});
 const productAction=async(label)=>{await record.getByRole('button',{name:'إجراءات '+qaProduct.name_ar,exact:true}).click();const urlBefore=page.url();await page.getByRole('menuitem',{name:label,exact:true}).click();const dialog=page.getByRole('dialog',{name:label,exact:true});await dialog.waitFor();assert.equal(page.url(),urlBefore,'Confirmation must open without route navigation');await dialog.getByRole('checkbox').check();await dialog.getByRole('button',{name:'تأكيد الإجراء',exact:true}).click();};
 await productAction('إلغاء النشر');await record.getByText('غير منشور',{exact:true}).waitFor();assert.equal(qaProduct.active,false);assert.equal(visibilityChanges,1);
 await productAction('نشر المنتج');await record.getByText('منشور',{exact:true}).waitFor();assert.equal(qaProduct.active,true);assert.equal(visibilityChanges,2);
 await productAction('أرشفة المنتج');await page.waitForURL(/archived=1/);await record.getByText('مؤرشف',{exact:true}).waitFor();assert.equal(qaProduct.active,false);assert.ok(qaProduct.archived_at);assert.equal(visibilityChanges,3);
 await productAction('استعادة المنتج');await record.getByText('غير منشور',{exact:true}).waitFor();assert.equal(qaProduct.active,false);assert.equal(qaProduct.archived_at,null);assert.equal(visibilityChanges,4);
 await record.getByRole('link',{name:new RegExp(qaProduct.name_ar)}).first().click();
 await page.getByText('خصائص مخصصة للمنتج',{exact:true}).click();
 await page.getByLabel('اسم الخاصية 1',{exact:true}).fill('النكهة');
 await page.getByLabel('قيم الخاصية 1',{exact:true}).fill('فراولة، شوكولاتة');
 await page.getByRole('button',{name:'إضافة خاصية أخرى',exact:true}).click();
 await page.getByLabel('اسم الخاصية 2',{exact:true}).fill('الوزن');
 await page.getByLabel('قيم الخاصية 2',{exact:true}).fill('500g, 1kg');
 const customTable=page.getByRole('region',{name:'الخيارات المخصصة الناتجة',exact:true});
 assert.equal(await customTable.getByRole('checkbox').count(),4);
 await customTable.getByRole('checkbox',{name:'إضافة النكهة: فراولة / الوزن: 500g',exact:true}).uncheck();
 assert.equal(await page.locator('input[name=custom_option]').count(),3);
 await page.goto(base+'/catalog?section=products',{waitUntil:'domcontentloaded'});
 await record.getByText('غير منشور',{exact:true}).waitFor();
 await productAction('نشر المنتج');await record.getByText('منشور',{exact:true}).waitFor();assert.equal(visibilityChanges,5);
 await record.getByRole('link',{name:new RegExp(qaProduct.name_ar)}).first().click();await page.getByRole('heading',{name:'الخيارات والأسعار والمخزون',exact:true}).waitFor();
 await page.getByRole('button',{name:/منتج متعدد الخيارات/}).click();
 await page.getByRole('button',{name:'اللون',exact:true}).click();
 await page.getByRole('button',{name:'المقاس',exact:true}).click();
 await page.getByLabel('اللون',{exact:true}).fill('أسود، أبيض');
 await page.getByLabel('المقاس',{exact:true}).fill('S, M, L');
 const builderTable=page.getByRole('region',{name:'الخيارات الناتجة',exact:true});
 await builderTable.getByRole('checkbox',{name:'إضافة أسود / S',exact:true}).waitFor();
 assert.equal(await builderTable.getByRole('checkbox').count(),6);
 await builderTable.getByRole('checkbox',{name:'إضافة أسود / S',exact:true}).uncheck();
 assert.equal(await page.locator('input[name=option]').count(),5);
 await page.getByRole('button',{name:/منتج بسيط/}).click();
 await page.getByRole('button',{name:'تجهيز المنتج البسيط',exact:true}).waitFor();
 await page.getByRole('link',{name:'إضافة خيار',exact:true}).click();const optionForm=page.getByRole('dialog',{name:'إضافة خيار'});await optionForm.waitFor();assert.equal(await optionForm.locator('input[name=product_id]').inputValue(),qaProduct.id);
 quickCreateFixture=true;
 await page.goto(base+'/catalog?section=products&new=1',{waitUntil:'domcontentloaded'});
 const quickSave=page.getByRole('button',{name:'حفظ مسودة بسيطة',exact:true});
 await quickSave.click();
 await page.getByRole('alert').filter({hasText:/الحقول المطلوبة|قيمة الحقل المطلوب/}).waitFor();
 assert.equal(quickProduct,null);
 await page.locator('input[name=name_ar]').fill('QA مسودة سريعة');
 await page.getByRole('combobox',{name:'التصنيف',exact:true}).click();
 await page.getByRole('option',{name:qaCategory.name_ar,exact:true}).click();
 const fastPrice=page.locator('input[name="initial_price_'+regionId+'"]');
 await fastPrice.fill('٧٥٠٠');assert.equal(await fastPrice.inputValue(),'7500');
 for(const width of [320,360,390]){
  await page.setViewportSize({width,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Quick product fits '+width);
 }
 await page.screenshot({path:join(output,'screenfix-quick-product.png')});
 await quickSave.click();await page.waitForURL(new RegExp('/catalog/products/'+quickProductId));
 await page.getByRole('heading',{name:'قياسي',exact:true}).waitFor();
 assert.equal(quickProduct.active,false);assert.equal(quickOptionCalls,1);assert.equal(quickPriceCalls,1);
 assert.equal(await page.locator('[data-slot=product-next-step] a').getAttribute('href'),'/inventory?tab=receipts&new=1&variant='+quickVariantId);
 quickCreateFixture=false;
 console.log('PASS screenfix quick draft: required fields are checked; one inactive product gets one standard option from the first screen.');
 await page.goto(base+'/catalog?section=products&new=1',{waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:'إضافة منتج جديد',exact:true}).waitFor();
 await page.screenshot({path:join(output,'catalog-product-create-390.png')});
 assert.equal(await page.locator('.ob-wizard-nav').getByRole('button').count(),4,'Four-step creation is required');
 await page.getByRole('button',{name:'التالي',exact:true}).click();
 assert.equal(await page.locator('.ob-wizard').getAttribute('data-step'),'0','Required data blocks advancing');
 await page.locator('input[name=name_ar]').fill('QA أسعار مستقلة');
 await page.getByRole('combobox',{name:'التصنيف',exact:true}).click();
 await page.getByRole('option',{name:qaCategory.name_ar,exact:true}).click();
 await page.getByRole('button',{name:'التالي',exact:true}).click();
 await page.getByRole('button',{name:'خيارات قياسية',exact:true}).click();
 await page.getByRole('button',{name:'اللون',exact:true}).click();
 await page.getByRole('button',{name:'المقاس',exact:true}).click();
 await page.getByLabel('اللون',{exact:true}).fill('أسود، أبيض');
 await page.getByLabel('المقاس',{exact:true}).fill('S, M');
 assert.equal(await page.locator('input[name=option]').count(),4);
 await page.getByRole('checkbox',{name:'إضافة أسود / S',exact:true}).uncheck();
 assert.equal(await page.locator('input[name=option]').count(),3);
 await page.getByRole('button',{name:/منتج بسيط/}).click();
 assert.equal(await page.locator('input[name=mode]').inputValue(),'simple');
 await page.getByRole('button',{name:'التالي',exact:true}).click();
 const initialPrice=page.locator('input[name="initial_price_'+regionId+'"]');
 await initialPrice.fill('١٢٥٠٠');assert.equal(await initialPrice.inputValue(),'12500');
 assert.equal(await initialPrice.getAttribute('inputmode'),'numeric');
 assert.equal(await page.locator('input[name=initial_price_region]').inputValue(),regionId);
 await page.getByRole('button',{name:'السابق',exact:true}).click();
 await page.getByRole('button',{name:'تحديد الخيارات لاحقاً',exact:true}).click();
 assert.equal(await page.locator('input[name=mode]').inputValue(),'later');assert.equal(await page.locator('input[name=initial_price_region]').count(),0);
 await page.getByRole('button',{name:/منتج متعدد الخيارات/}).click();
 await page.getByLabel('اسم الخاصية 1',{exact:true}).fill('التغليف');
 await page.getByLabel('قيم الخاصية 1',{exact:true}).fill('صندوق، كيس');
 assert.equal(await page.locator('input[name=custom_option]').count(),2);
 await page.getByRole('button',{name:'التالي',exact:true}).click();
 await page.locator('input[name="initial_price_'+regionId+'"]').fill('12000');
 await page.getByRole('button',{name:'السابق',exact:true}).click();
 await page.getByRole('button',{name:'تحديد الخيارات لاحقاً',exact:true}).click();
 assert.equal(await page.locator('input[name=custom_option]').count(),0);
 assert.equal(await page.locator('input[name=initial_price_region]').count(),0);
 await page.getByRole('button',{name:'السابق',exact:true}).click();
 assert.equal(await quickSave.count(),0,'Returning from advanced setup must not expose simple draft again');
 await page.getByRole('button',{name:'التالي',exact:true}).click();
 await page.getByRole('button',{name:'التالي',exact:true}).click();
 assert.equal(await page.locator('.ob-wizard').getAttribute('data-step'),'3','Deferring options skips the price step');
 await page.getByRole('button',{name:'السابق',exact:true}).click();
 assert.equal(await page.locator('.ob-wizard').getAttribute('data-step'),'1','Returning from review skips the price step');
 await page.getByRole('button',{name:'السابق',exact:true}).click();
 assert.equal(await page.getByRole('dialog').count(),0,'Product creation should be a full-page editor');
 const mainUrl='https://overback-qa.invalid/main.png',otherUrl='https://overback-qa.invalid/other.png';
 assert.equal(await page.locator('.ob-wizard').getAttribute('data-step'),'0');
 await page.getByRole('button',{name:'خيارات متقدمة: رابط الصورة',exact:true}).click();
 await page.getByLabel('روابط صور المنتج',{exact:true}).fill(mainUrl+'\n'+otherUrl);
 assert.equal(await page.locator('input[name=image_url]').inputValue(),mainUrl);
 assert.equal(await page.locator('input[name=gallery_urls]').inputValue(),otherUrl);
 const mediaGeometry=await page.locator('.ob-media-multiple').evaluate(el=>{const tiles=[...el.querySelectorAll('.ob-media-tile')].map(t=>t.getBoundingClientRect());return {columns:getComputedStyle(el).gridTemplateColumns.split(' ').length,tiles:tiles.map(t=>({top:t.top,width:t.width}))}});assert.equal(mediaGeometry.columns,3);assert.equal(mediaGeometry.tiles[0].top,mediaGeometry.tiles[1].top);assert.ok(mediaGeometry.tiles.every(t=>t.width>=64));await page.screenshot({path:join(output,'catalog-gallery-grid.png')});
 await page.getByRole('button',{name:'إجراءات الصورة 2',exact:true}).click();await page.getByRole('menuitem',{name:'تعيين الصورة 2 كرئيسية',exact:true}).click();
 assert.equal(await page.locator('input[name=image_url]').inputValue(),otherUrl);
 assert.equal(await page.locator('input[name=gallery_urls]').inputValue(),mainUrl);
 await page.getByRole('button',{name:'إجراءات الصورة 1',exact:true}).click();await page.getByRole('menuitem',{name:'إزالة الصورة 1',exact:true}).click();
 assert.equal(await page.locator('input[name=image_url]').inputValue(),'');
 assert.equal(await page.locator('input[name=gallery_urls]').inputValue(),mainUrl);
 await page.getByRole('button',{name:'إجراءات الصورة 1',exact:true}).click();await page.getByRole('menuitem',{name:'تعيين الصورة 1 كرئيسية',exact:true}).click();
 assert.equal(await page.locator('input[name=image_url]').inputValue(),mainUrl);
 assert.equal(await page.locator('input[name=gallery_urls]').inputValue(),'');
 await page.getByRole('button',{name:'إخفاء الروابط',exact:true}).click();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Product editor mobile overflow');
 // Real server-action submission against a loopback backend; reverse returned option order.
 initialCreateFixture=true;
 await page.getByRole('button',{name:'التالي',exact:true}).click();
 await page.getByRole('button',{name:/منتج متعدد الخيارات/}).click();
 await page.getByLabel('اسم الخاصية 1',{exact:true}).fill('التغليف');
 await page.getByLabel('قيم الخاصية 1',{exact:true}).fill('صندوق، كيس');
 await page.getByRole('button',{name:'التالي',exact:true}).click();
 await page.getByRole('button',{name:'سعر مستقل لكل خيار',exact:true}).click();
 await page.getByLabel('السعر الأولي التغليف: صندوق في منطقة التسعير التجريبية',{exact:true}).fill('12000');
 await page.getByLabel('السعر الأولي التغليف: كيس في منطقة التسعير التجريبية',{exact:true}).fill('13500');
 assert.equal(await page.locator('input[name=initial_price_cell]').count(),2);
 const submittedPrices=await page.locator('input[name=initial_price_cell]').first().evaluate(el=>{const data=new FormData(el.form);return data.getAll('initial_price_cell').map((key,i)=>({key,price:data.get('initial_cell_'+i)}));});
 assert.deepEqual(submittedPrices.map(p=>p.price),['12000','13500']);
 await page.getByRole('button',{name:'التالي',exact:true}).click();
 await page.getByRole('heading',{name:'مراجعة المنتج',exact:true}).waitFor();
 await page.getByRole('button',{name:'حفظ المسودة والمتابعة',exact:true}).click();
 await page.waitForURL(url=>url.pathname==='/catalog/products/'+initialProductId||url.searchParams.has('status'));
 assert.equal(new URL(page.url()).pathname,'/catalog/products/'+initialProductId,'Draft creation response: '+new URL(page.url()).searchParams.get('status'));
 assert.equal(new URL(page.url()).searchParams.get('status'),'initial-prices-saved');
 await page.getByText('تم إنشاء المنتج وخياراته وحفظ الأسعار الأولية. جهز المخزون قبل البيع.',{exact:true}).waitFor();
 assert.equal(initialSavedPrices.length,2);
 await page.getByRole('heading',{name:'التغليف: صندوق',exact:true}).waitFor();
 await page.getByRole('heading',{name:'التغليف: كيس',exact:true}).waitFor();
 assert.equal(await page.getByText('تعذر تحميل معلومات المنتج.',{exact:false}).count(),0,'Workspace must load before testing correction restrictions');
 assert.equal(await page.getByText('تصحيح قيم الخيار المخصص',{exact:true}).count(),0,'priced options cannot be corrected');
 const priceMatrix=page.locator('#prices .ob-price-matrix');await priceMatrix.waitFor();
 const matrixInput=priceMatrix.locator('input[name^="price_"]').first();
 const matrixOriginal=await matrixInput.inputValue();
 assert.equal(await priceMatrix.locator('input[name=cell]').count(),2,'Exactly one native field per variant/region');
 await matrixInput.fill('14000');
 await priceMatrix.getByText('معدّل',{exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'حفظ الأسعار',exact:true}).isDisabled(),true);
 const matrixViewport=page.viewportSize();
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:844});
  assert.equal(await priceMatrix.locator('.ob-price-matrix-region').first().isVisible(),width<768);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Product price matrix viewport '+width);
  assert.equal(await matrixInput.inputValue(),'14000','Responsive layout must preserve unsaved value');
  await page.screenshot({path:join(output,'catalog-product-price-matrix-'+width+'.png')});
 }
 if(matrixViewport)await page.setViewportSize(matrixViewport);
 await page.getByRole('button',{name:'تراجع عن التعديلات',exact:true}).click();
 assert.equal(await matrixInput.inputValue(),matrixOriginal);
 await page.goto(base+'/catalog/bulk-prices?region='+regionId,{waitUntil:'domcontentloaded'});
 const bulkPriceTable=page.getByRole('region',{name:'أسعار المنطقة',exact:true});
 await bulkPriceTable.waitFor();
 const bulkPriceInput=bulkPriceTable.locator('input[name^="price_"]').first();
 const bulkOriginal=await bulkPriceInput.inputValue();
 await bulkPriceInput.fill('15000');
 await bulkPriceTable.getByText('معدّل',{exact:true}).waitFor();
 await page.getByRole('checkbox',{name:/راجعت أسعار هذه المنطقة/}).check();
 assert.ok(await page.getByRole('button',{name:'حفظ التغييرات',exact:true}).isEnabled());
 await page.getByRole('button',{name:'تراجع عن التعديلات',exact:true}).click();
 assert.equal(await bulkPriceInput.inputValue(),bulkOriginal);
 assert.ok(await page.getByRole('button',{name:'حفظ التغييرات',exact:true}).isDisabled());
 await page.screenshot({path:join(output,'catalog-bulk-prices.png')});

 // Isolated backend fixture: remove prices for an unused draft, then verify correction.
 const savedPriceFixture=initialSavedPrices;initialSavedPrices=[];
 await page.goto(base+'/catalog/products/'+initialProductId,{waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:'التغليف: صندوق',exact:true}).waitFor();
 const correction=page.locator('section').filter({has:page.getByRole('heading',{name:'التغليف: صندوق',exact:true})}).filter({has:page.getByText('تصحيح قيم الخيار المخصص',{exact:true})}).last();
 await correction.getByText('تصحيح قيم الخيار المخصص',{exact:true}).click();
 await correction.getByLabel('قيمة التغليف',{exact:true}).fill('علبة');
 await correction.getByRole('checkbox',{name:'راجعت القيم الجديدة.',exact:true}).check();
 await correction.getByRole('button',{name:'حفظ تصحيح الخيار',exact:true}).click();
 await page.getByText('تم تصحيح قيم الخيار مع الاحتفاظ بمعرّفه ورمزه.',{exact:true}).waitFor();
 assert.equal(initialCreatedVariants.find(v=>v.id===initialVariantIds[0]).sku,'QA-INITIAL-0');
 failProductStock=true;
 await page.goto(base+'/catalog/products/'+initialProductId,{waitUntil:'domcontentloaded'});
 await page.getByText(/تعذر تحميل بعض بيانات المخزون/).waitFor();
 assert.ok(await page.getByText('غير متاح',{exact:true}).first().isVisible());
 assert.equal(await page.getByRole('button',{name:'إجراءات المنتج',exact:true}).count(),0);
 assert.equal(await page.getByRole('link',{name:'استلام مخزون',exact:true}).first().getAttribute('href'),'/inventory?tab=receipts&new=1&variant='+initialCreatedVariants[0].id);
 await page.screenshot({path:join(output,'screenfix-product-stock-warning.png')});
 renameProductFixture=true;
 await page.getByRole('link',{name:'البيانات والصور',exact:true}).click();
 await page.locator('input[name=name_ar]').fill('QA تعديل رغم تعذر المخزون');
 await page.getByRole('button',{name:'حفظ التغييرات',exact:true}).click();
 await page.getByText('تم الحفظ.',{exact:true}).waitFor();
 assert.equal(initialCreatedProduct.name_ar,'QA تعديل رغم تعذر المخزون');
 assert.equal(initialCreatedProduct.active,false);
 failProductStock=false;renameProductFixture=false;
 console.log('PASS screenfix product: failed stock read keeps draft editable, stock unknown, contextual receipt link and guarded publishing.');
 initialSavedPrices=savedPriceFixture;
 initialCreateFixture=false;
 customTransferFixture=true;
 await page.goto(base+'/catalog/transfer',{waitUntil:'domcontentloaded'});
 const customPayload=[{category_id:qaCategory.id,name_ar:'QA custom transfer',description:'',variants:[{name_ar:'التغليف: صندوق',sku:'QA-TRANSFER-CUSTOM',barcode:null,custom_attributes:[{name:'التغليف',value:'صندوق'}]}]}];
 await page.locator('textarea[name=payload]').fill(JSON.stringify(customPayload));
 await page.getByRole('button',{name:'استيراد المسودات',exact:true}).waitFor();
 assert.ok(await page.getByRole('button',{name:'استيراد المسودات',exact:true}).isDisabled());
 await page.locator('[data-slot=checkbox][data-field-name=confirmed]').check();
 await page.getByRole('button',{name:'استيراد المسودات',exact:true}).click();
 await page.getByText('تم إنشاء المسودات.',{exact:true}).waitFor();assert.equal(customImportCalls,1);
 const customExport=await page.request.get(base+'/catalog/transfer/export?page=0');
 assert.equal(customExport.status(),200);assert.match(customExport.headers()['cache-control'],/no-store/);
 const snapshot=await customExport.json();assert.equal(snapshot.format,'overback.catalog.snapshot.v1');assert.deepEqual(snapshot.products[0].catalog_variants.map(v=>v.custom_attributes),initialCreatedVariants.map(v=>v.custom_attributes));
 customTransferFixture=false;

 await page.goto(base+'/catalog?section=products',{waitUntil:'domcontentloaded'});await record.getByText('منشور',{exact:true}).waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Catalog actions mobile overflow');
 const metrics=page.locator('dl[aria-label="إحصائيات جميع المنتجات"]');await metrics.waitFor();
 assert.equal(await metrics.locator('div').filter({hasText:'إجمالي المنتجات'}).locator('dd').innerText(),'1');
 await page.getByRole('button',{name:'إجراءات جماعية',exact:true}).click();
 const batch=page.getByRole('form',{name:'إجراءات المنتجات الجماعية',exact:true});
 await batch.getByRole('checkbox',{name:qaProduct.name_ar,exact:true}).check();
 assert.equal(await batch.getByText('المحدد: 1 / 10',{exact:true}).count(),1);
 await batch.getByRole('checkbox',{name:'أؤكد تنفيذ الإجراء على المنتجات المحددة.',exact:true}).check();
 await batch.getByRole('button',{name:'تنفيذ الإجراء الجماعي',exact:true}).click();
 await batch.getByRole('status').getByText(/تم الإجراء/).waitFor();assert.equal(qaProduct.active,false);
 await batch.getByRole('button',{name:'تحديث القائمة',exact:true}).click();
 await record.getByText('غير منشور',{exact:true}).waitFor();
 for(const [section,title,field,pattern] of [['variants','إضافة خيار','sku',/^SKU-[A-F0-9]{12}$/],['regions','إضافة مناطق التسعير','code',/^region-[a-f0-9]{12}$/]]){
  await page.goto(base+'/catalog?section='+section+'&new=1',{waitUntil:'domcontentloaded'});const dialog=page.getByRole('dialog',{name:title});await dialog.waitFor();const input=dialog.locator('input[name='+field+']');const first=await input.inputValue();assert.match(first,pattern);await dialog.getByRole('button',{name:'توليد رمز',exact:true}).click();await until(async()=>await input.inputValue()!==first,'generated catalog code');assert.match(await input.inputValue(),pattern);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Generated code form overflow');
 }

 await page.goto(base+'/staff',{waitUntil:'domcontentloaded'});
 await page.getByRole('link',{name:'إضافة مندوب',exact:true}).click();
 const createCourier=page.getByRole('dialog',{name:'إضافة أو تعديل عضوية'});
 await createCourier.waitFor();
 assert.equal(await createCourier.locator('select[name=role]').inputValue(),'courier');
 await page.goto(base+'/staff',{waitUntil:'domcontentloaded'});
 const staffRecord=page.locator('.ob-records-list table[aria-label="الموظفون"] [data-record-id]').filter({has:page.getByRole('heading',{name:qaStaff.email,exact:true})});
 await staffRecord.waitFor();assert.equal(await staffRecord.count(),1,'Exactly one mobile staff record for the selected employee');
 await staffRecord.getByRole('link',{name:'إدارة العضوية',exact:true}).click();
 const staffEdit=page.getByRole('dialog',{name:'إدارة العضوية'});await staffEdit.waitFor();
 assert.equal(await staffEdit.locator('input[name=email]').inputValue(),qaStaff.email);
 assert.equal(await staffEdit.locator('select[name=role]').inputValue(),qaStaff.role);
 assert.equal(await staffEdit.locator('select[name=active]').inputValue(),'true');
 assert.ok(await staffEdit.locator('input[name=email]').getAttribute('readonly')!==null);
 await page.goto(base+'/inventory?tab=suppliers',{waitUntil:'domcontentloaded'});
 const supplierViewport=page.viewportSize();
 await page.getByRole('heading',{level:1,name:'الموردون',exact:true}).waitFor();
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.locator('[data-slot=breadcrumb]').isVisible(),false,'No duplicate mobile breadcrumb');
 await page.setViewportSize({width:1440,height:900});
 await page.getByRole('navigation',{name:'مسار الصفحة'}).getByText('الموردون',{exact:true}).waitFor();
 await page.setViewportSize(supplierViewport);
 const suppliers=page.locator('.ob-records-list');
 await suppliers.getByRole('button',{name:'إيقاف المورد',exact:true}).click();
 const stopSupplier=page.getByRole('dialog',{name:'إيقاف المورد'});await stopSupplier.waitFor();
 await stopSupplier.getByRole('checkbox').check();await stopSupplier.getByRole('button',{name:'تأكيد الإيقاف',exact:true}).click();
 await suppliers.getByRole('button',{name:'إعادة التفعيل',exact:true}).waitFor();assert.equal(qaSupplier.active,false);assert.equal(supplierChanges,1);
 await suppliers.getByRole('button',{name:'إعادة التفعيل',exact:true}).click();
 const restoreSupplier=page.getByRole('dialog',{name:'إعادة تفعيل المورد'});await restoreSupplier.waitFor();await restoreSupplier.getByRole('checkbox').check();await restoreSupplier.getByRole('button',{name:'تأكيد إعادة التفعيل',exact:true}).click();
 await suppliers.getByRole('button',{name:'إيقاف المورد',exact:true}).waitFor();assert.equal(supplierChanges,2);
 await page.goto(base+'/content',{waitUntil:'domcontentloaded'});
 const banners=page.locator('[data-slot=card]').filter({has:page.getByRole('heading',{name:qaBanner.title,exact:true})}).filter({hasNot:page.locator('[data-slot=card]')});
 await banners.waitFor();assert.equal(await banners.count(),1,'Exactly one banner card for the selected banner');
 await banners.getByRole('button',{name:'إيقاف النشر',exact:true}).click();const stopBanner=page.getByRole('dialog',{name:'إيقاف النشر'});await stopBanner.waitFor();
 await stopBanner.getByRole('checkbox').check();await stopBanner.getByRole('button',{name:'تأكيد',exact:true}).click();
 await banners.getByRole('button',{name:'إعادة النشر',exact:true}).waitFor();assert.equal(qaBanner.active,false);assert.equal(bannerChanges,1);
 await banners.getByRole('button',{name:'إعادة النشر',exact:true}).click();const restoreBanner=page.getByRole('dialog',{name:'إعادة النشر'});await restoreBanner.waitFor();await restoreBanner.getByRole('checkbox').check();await restoreBanner.getByRole('button',{name:'تأكيد',exact:true}).click();
 await banners.getByRole('button',{name:'إيقاف النشر',exact:true}).waitFor();assert.equal(qaBanner.active,true);assert.equal(bannerChanges,2);
 await banners.getByRole('button',{name:'حذف الشريحة',exact:true}).click();const blockedBanner=page.getByRole('dialog',{name:'حذف الشريحة'});await blockedBanner.getByRole('alert').waitFor();assert.equal(await blockedBanner.getByRole('button',{name:'تأكيد الحذف'}).count(),0);await blockedBanner.getByRole('button',{name:'رجوع',exact:true}).click();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Content actions mobile overflow');
 lifecycleFixture=false;
 // Category management: actual client ordering and guarded removal submission.
 categoryFixture=true;
 await page.goto(base+'/catalog?section=categories',{waitUntil:'domcontentloaded'});
 const categoryRecords=page.locator('.ob-records-list');
 await categoryRecords.getByText('تصنيف مرتبط',{exact:true}).waitFor();
 const categoryHeader=page.locator('.ob-page-toolbar').first();assert.ok((await categoryHeader.boundingBox()).height<=110,'Category heading must not collapse vertically');
 await page.screenshot({path:join(output,'catalog-categories-390.png')});
 const editCategoryUrl=page.url();await categoryRecords.getByRole('button',{name:'إجراءات تصنيف مرتبط',exact:true}).click();await page.getByRole('menuitem',{name:'تعديل',exact:true}).click();assert.equal(page.url(),editCategoryUrl,'Category editor opens locally');
 const categoryDialog=page.getByRole('dialog',{name:'تعديل تصنيف',exact:true});await categoryDialog.waitFor();const switcher=categoryDialog.getByRole('switch',{name:'إظهار التصنيف في المتجر',exact:true});
 for(let state=0;state<2;state++){await switcher.click();await until(async()=>await switcher.evaluate(el=>{const b=el.getBoundingClientRect(),t=el.querySelector('[data-slot=switch-thumb]').getBoundingClientRect();return t.left>=b.left&&t.right<=b.right&&t.top>=b.top&&t.bottom<=b.bottom}),'RTL switch thumb inside track');}
 await page.screenshot({path:join(output,'catalog-category-editor-390.png')});page.once('dialog',d=>d.accept());await categoryDialog.getByRole('button',{name:'إلغاء',exact:true}).click();await categoryDialog.waitFor({state:'hidden'});await categoryRecords.getByText('تصنيف مرتبط',{exact:true}).waitFor();
 assert.ok(await categoryRecords.getByText('2 منتج · 0 نشط',{exact:true}).isVisible());
 for(const name of ['تصنيف مرتبط','تصنيف نشط']){await categoryRecords.getByRole('button',{name:'إجراءات '+name,exact:true}).click();await page.getByRole('menuitem',{name:'حذف التصنيف',exact:true}).click();const blocked=page.getByRole('dialog',{name:'حذف التصنيف'});await blocked.getByRole('alert').waitFor();assert.equal(await blocked.getByRole('button',{name:'حذف التصنيف نهائياً'}).count(),0);await blocked.getByRole('button',{name:'رجوع',exact:true}).click();}
 await page.getByText('ترتيب ظهور التصنيفات',{exact:true}).click();
 const orderForm=page.locator('form').filter({has:page.getByRole('button',{name:'حفظ ترتيب التصنيفات',exact:true})});
 await orderForm.getByRole('button',{name:'تقديم تصنيف فارغ',exact:true}).click();
 assert.deepEqual(await orderForm.locator('input[name=ordered]').evaluateAll(els=>els.map(e=>e.value)),[fixtureId(175),fixtureId(174),fixtureId(176)]);
 await orderForm.getByRole('checkbox',{name:'راجعت ترتيب التصنيفات.',exact:true}).check();
 await orderForm.getByRole('button',{name:'حفظ ترتيب التصنيفات',exact:true}).click();
 await until(()=>categoryReorders===1,'Category reorder submitted');
 await page.getByText('تم حفظ ترتيب التصنيفات.',{exact:true}).first().waitFor();
 await categoryRecords.getByRole('button',{name:'إجراءات تصنيف فارغ',exact:true}).click();await page.getByRole('menuitem',{name:'حذف التصنيف',exact:true}).click();
 const deleteDialog=page.getByRole('dialog',{name:'حذف التصنيف'});await deleteDialog.waitFor();
 await deleteDialog.getByRole('checkbox').check();
 await deleteDialog.getByRole('button',{name:'حذف التصنيف نهائياً',exact:true}).click();
 await until(()=>categoryDeletes===1,'Category deletion submitted');
 await page.getByText('تم حذف التصنيف غير المستخدم.',{exact:true}).first().waitFor();
 await until(async()=>await categoryRecords.getByText('تصنيف فارغ',{exact:true}).count()===0,'Deleted category disappeared');
 assert.ok(await categoryRecords.getByText('تصنيف مرتبط',{exact:true}).isVisible());
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Category actions mobile overflow');
 categoryFixture=false;
 // Exact exchange rate edit: actual Next form, stale compare-and-set and retry.
 rateFixture=true;await page.goto(base+'/catalog?section=rates',{waitUntil:'domcontentloaded'});
 await page.getByRole('navigation',{name:'إعدادات التسعير والتوصيل',exact:true}).waitFor();
 const rateRecords=page.locator('.ob-records-list');
 await rateRecords.getByText(rateOriginal+' ر.ي',{exact:true}).waitFor();
 await rateRecords.getByRole('button',{name:'إجراءات منطقة الصرف التجريبية / SAR',exact:true}).click();await page.getByRole('menuitem',{name:'تعديل',exact:true}).click();
 const rateInput=page.locator('input[name=yer_per_unit]');await rateInput.waitFor();assert.equal(await rateInput.inputValue(),rateOriginal);
 assert.deepEqual(JSON.parse(await page.locator('input[name=expected_setting]').inputValue()),{rate_id:fixtureId(177)});
 await rateInput.fill('123456789012345.12345679');
 qaRate={...qaRate,yer_per_unit:rateConcurrent,rate_id:fixtureId(178)};
 await page.getByRole('button',{name:'حفظ التغييرات',exact:true}).click();
 await page.waitForURL(u=>u.searchParams.get('status')==='settings-stale');
 assert.equal(rateAttempts,1);assert.equal(rateWrites,0);
 await rateRecords.getByText(rateConcurrent+' ر.ي',{exact:true}).waitFor();
 await rateRecords.getByRole('button',{name:'إجراءات منطقة الصرف التجريبية / SAR',exact:true}).click();await page.getByRole('menuitem',{name:'تعديل',exact:true}).click();
 await rateInput.waitFor();assert.equal(await rateInput.inputValue(),rateConcurrent);
 assert.deepEqual(JSON.parse(await page.locator('input[name=expected_setting]').inputValue()),{rate_id:fixtureId(178)});
 await rateInput.fill('123456789012345.12345679');await page.getByRole('button',{name:'حفظ التغييرات',exact:true}).click();
 await page.waitForURL(u=>u.searchParams.get('status')==='saved');assert.equal(rateAttempts,2);assert.equal(rateWrites,1);
 await rateRecords.getByText('123456789012345.12345679 ر.ي',{exact:true}).waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Pricing settings mobile overflow');
 rateFixture=false;
 legacyOrders=true;
 await page.goto(base+'/orders?status=confirmable',{waitUntil:'domcontentloaded'});
 await page.getByText(/نعرض كل الطلبات المعلّقة/).waitFor();
 const fallbackQueries=orderQueries.filter(q=>q.status==='eq.pending_confirmation').slice(-2);
 assert.equal(fallbackQueries.length,2);
 assert.equal(fallbackQueries[0].overback_can_confirm,'eq.true');
 assert.equal(fallbackQueries[1].overback_can_confirm,undefined);
 assert.equal(await page.locator('input[type=hidden][name=status]').first().inputValue(),'pending_confirmation');
 legacyOrders=false;
 console.log('PASS missing computed field falls back to a clearly labelled pending queue');
 // Experience batch 1: actual built UI on isolated fixture data, no live writes.
 await page.goto(base+'/orders',{waitUntil:'domcontentloaded'});
 const orderToolbar=page.locator('[data-slot=page-toolbar]').filter({visible:true});
 await orderToolbar.getByRole('heading',{name:'قائمة الطلبات',exact:true}).waitFor();
 assert.equal(await orderToolbar.count(),1,'One visible shared orders toolbar');
 assert.ok(await orderToolbar.getByRole('link',{name:'نقاط البيع',exact:true}).isVisible());
 await page.locator('[data-slot=responsive-records]').waitFor();
 assert.equal(await page.locator('[data-slot=order-detail]').count(),0,'No hidden order mutation forms in list');
 const originalOrderViewport=page.viewportSize();
 for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:844});
  const geometry=await orderToolbar.evaluate(el=>{
   const title=el.querySelector('.ob-page-toolbar-title').getBoundingClientRect();
   const actions=el.querySelector('.ob-page-toolbar-actions').getBoundingClientRect();
   return {titleWidth:title.width,overlap:Math.min(title.right,actions.right)>Math.max(title.left,actions.left)+1&&Math.min(title.bottom,actions.bottom)>Math.max(title.top,actions.top)+1,scrollWidth:document.documentElement.scrollWidth,viewport:innerWidth};
  });
  assert.ok(geometry.titleWidth>=65&&!geometry.overlap&&geometry.scrollWidth<=geometry.viewport+1,'Orders toolbar geometry '+width+': '+JSON.stringify(geometry));
  await assertSingleResponsiveRecords(page,width);
  const inputBounds=await page.locator('#order-search').boundingBox();
  const buttonBounds=await page.getByRole('button',{name:'بحث عن طلب'}).boundingBox();
  assert.ok(Math.abs(inputBounds.y-buttonBounds.y)<5,'Order search stays on one line');
  await page.screenshot({path:join(output,'orders-list-'+width+'.png')});
 }
 if(originalOrderViewport)await page.setViewportSize(originalOrderViewport);
 await page.locator('[data-slot=page-pagination]').filter({visible:true}).waitFor();
 // Filter dialog includes every state; the compact search must preserve it.
 await page.getByRole('button',{name:'الفلاتر',exact:true}).click();
 const orderFilter=page.getByRole('dialog',{name:'تصفية السجلات',exact:true});
 await orderFilter.getByRole('combobox').selectOption('delivered');
 await orderFilter.getByRole('button',{name:'تطبيق الفلاتر',exact:true}).click();
 await page.waitForURL(u=>u.searchParams.get('status')==='delivered');
 await orderFilter.waitFor({state:'hidden'});
 await page.getByRole('heading',{name:'طلب '+deliveredId.slice(0,8),exact:true}).waitFor();
 await until(()=>orderQueries.some(q=>q.status==='eq.delivered'),'Order status filter reached backend');
 await page.getByRole('navigation',{name:'حالات الطلبات السريعة'}).getByRole('link',{name:'الكل',exact:true}).click();
 await page.waitForURL(u=>!u.searchParams.get('status'));
 const emptyOrderSearch=page.locator('input[name=q]');
 await emptyOrderSearch.fill('999999999');
 await page.getByRole('button',{name:'بحث عن طلب'}).click();
 await page.getByRole('heading',{name:'لا توجد طلبات في هذه الصفحة.',exact:true}).waitFor();
 await page.getByRole('link',{name:'مسح التصفية',exact:true}).click();
 await page.getByRole('heading',{name:'طلب '+preparingId.slice(0,8),exact:true}).waitFor();
 const search=page.locator('input[name=q]');await search.fill('777111222');await page.getByRole('button',{name:'بحث عن طلب'}).click();
 await page.getByRole('heading',{name:'طلب '+deliveredId.slice(0,8),exact:true}).waitFor();await until(()=>orderQueries.some(q=>q['address_snapshot->>phone']?.includes('777111222')),'Phone filter');
 await until(async()=>await page.getByRole('heading',{name:'طلب '+preparingId.slice(0,8),exact:true}).filter({visible:true}).count()===0,'Phone results narrowed');
 await page.getByRole('link',{name:'طلب '+deliveredId.slice(0,8),exact:true}).filter({visible:true}).click();
 await page.locator('[data-slot=order-detail]').filter({visible:true}).waitFor();
 assert.equal(await page.locator('[data-slot=responsive-records]').filter({visible:true}).count(),0,'Details do not duplicate list');
 await page.getByRole('heading',{name:'بيانات العميل',exact:true}).waitFor();
 await page.getByRole('heading',{name:'الدفع والفاتورة',exact:true}).waitFor();
 await page.screenshot({path:join(output,'order-detail-delivered.png')});
 await page.getByRole('link',{name:'طلب إرجاع المنتجات'}).click();
 await page.getByRole('button',{name:'تسجيل طلب الإرجاع'}).waitFor();assert.equal(await page.locator('input[name=order]').getAttribute('type'),'hidden');
 await page.getByRole('link',{name:'جزء من الطلب'}).click();const amount=page.locator('input[name="variant:'+variantId+'"]');await amount.waitFor();
 await page.getByRole('button',{name:'زيادة كمية منتج الاختبار — قياسي'}).click();assert.equal(await amount.inputValue(),'1');
 await page.getByRole('button',{name:'منتج تالف',exact:true}).click();assert.equal(await page.locator('input[name=note]').inputValue(),'منتج تالف');
 assert.equal(await page.getByRole('button',{name:'تسجيل طلب الإرجاع'}).count(),1);
 await page.screenshot({path:join(output,'experience-return-partial.png')});
 await page.getByRole('button',{name:'أقسام المرتجعات',exact:true}).click();await page.getByRole('menuitem',{name:'سياسات الإرجاع',exact:true}).click();await page.getByRole('heading',{name:'السياسات المحفوظة'}).waitFor();await page.getByText('QA policy category',{exact:true}).waitFor();assert.equal(await page.locator('input[name=order]').count(),0);await page.getByRole('button',{name:'تعديل السياسة',exact:true}).click();const policyDialog=page.getByRole('dialog',{name:'تعديل السياسة'});await policyDialog.waitFor();assert.equal(await policyDialog.getByLabel('مدة الإرجاع بالأيام').inputValue(),'14');await policyDialog.getByLabel('الإرجاع',{exact:true}).selectOption('false');assert.equal(await policyDialog.getByLabel('مدة الإرجاع بالأيام').count(),0);await page.keyboard.press('Escape');await policyDialog.waitFor({state:'hidden'});
 await page.goto(base+'/orders?order='+preparingId+'&page=2&status=preparing&q=777',{waitUntil:'domcontentloaded'});
 const preparationBeforeDismiss=preparationRequests;
 await page.getByRole('button',{name:'جاهز للشحن',exact:true}).click();
 const readinessDialog=page.getByRole('alertdialog',{name:'تأكيد جاهزية الطلب'});
 await readinessDialog.waitFor();
 assert.equal(await readinessDialog.locator('input[name=confirmed]').inputValue(),'yes');
 await readinessDialog.getByRole('button',{name:'رجوع',exact:true}).click();
 await readinessDialog.waitFor({state:'hidden'});
 assert.equal(preparationRequests,preparationBeforeDismiss,'Dismissing the confirmation must not mutate the order');
 const picker=page.getByRole('group',{name:'اختيار المندوب'});await picker.waitFor();const courierSearch=picker.getByRole('textbox',{name:'البحث: اختيار المندوب'});await courierSearch.fill('لا يوجد مطابق');await picker.getByRole('status').waitFor();assert.equal(await picker.getByRole('radio').count(),0);
 await courierSearch.fill('مندوب الاختبار 2');await picker.getByRole('radio',{name:'مندوب الاختبار 2'}).check();
 const assignment=page.locator('form').filter({has:picker});await assignment.locator('[data-slot=checkbox][data-field-name=confirmed]').check();await assignment.getByRole('button',{name:'حفظ التعيين'}).click();
 await page.getByText('تم تحديث الطلب.',{exact:true}).waitFor();assert.equal(assignmentRequests,1);assert.equal(assigned,qaCouriers[1].user_id);
 const afterAssignment=new URL(page.url());
 for(const [param,value] of Object.entries({page:'2',status:'preparing',q:'777'}))assert.equal(afterAssignment.searchParams.get(param),value);
 await page.getByRole('link',{name:'العودة لنتائج البحث',exact:true}).waitFor();
 // Independent preparation remains available if courier lookup is unavailable.
 courierLookupFailure=true;
 await page.goto(base+'/orders?order='+preparingId,{waitUntil:'domcontentloaded'});
 await page.getByText('تعذر تحميل بيانات المندوبين. حدّث الصفحة قبل التعيين.',{exact:true}).waitFor();
 assert.ok(await page.getByRole('button',{name:'جاهز للشحن',exact:true}).isVisible());
 assert.equal(await page.getByRole('button',{name:'حفظ التعيين',exact:true}).count(),0);
 courierLookupFailure=false;assignmentFailure=true;
 await page.goto(base+'/orders?order='+preparingId,{waitUntil:'domcontentloaded'});
 const changedPicker=page.getByRole('group',{name:'اختيار المندوب'});await changedPicker.waitFor();
 await changedPicker.getByRole('radio',{name:'مندوب الاختبار 3'}).check();
 const changedAssignment=page.locator('form').filter({has:changedPicker});
 await changedAssignment.locator('[data-slot=checkbox][data-field-name=confirmed]').check();await changedAssignment.getByRole('button',{name:'حفظ التعيين'}).click();
 await page.getByText('المندوب المحدد لم يعد متاحاً. اختر مندوباً نشطاً آخر.',{exact:true}).waitFor();
 assert.equal(assignmentRequests,2);assert.equal(assigned,qaCouriers[1].user_id);assignmentFailure=false;
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Experience mobile overflow');
 await page.screenshot({path:join(output,'experience-courier-picker.png')});
 // An unassigned order must not offer stock issue or expose sales access to inventory staff.
 for(const role of ['owner','inventory']){
  membershipRole=role;
  await page.goto(base+'/inventory/dispatch',{waitUntil:'domcontentloaded'});
  await page.getByText('تسجيل خروج المخزون',{exact:true}).first().waitFor();
  assert.equal(await page.getByRole('button',{name:'تسجيل خروج المخزون'}).count(),1);
  const assign=page.getByRole('link',{name:'تعيين مندوب',exact:true});
  if(role==='owner')assert.equal(await assign.getAttribute('href'),'/orders?order='+preparingId+'#order-actions');
  else {assert.equal(await assign.count(),0);await page.getByText(/اطلب من مسؤول الطلبات/).waitFor();}
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 }
 await page.goto(base+'/inventory/dispatch?status=delivery_failed&page=2',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'تسجيل الإرجاع الكامل'}).first().waitFor();
 assert.equal(await page.locator('form input[name=page]').first().inputValue(),'2');
 assert.equal(await page.getByRole('button',{name:'تسجيل خروج المخزون'}).count(),0);
 console.log('PASS dispatch assignment, warehouse role isolation and return context');
 membershipRole='owner';
 // Same install identity and role-specific navigation for every authorized staff role.
 await page.setViewportSize({width:390,height:844});
 for(const role of ['admin','accountant','inventory','sales','support','content']){
  membershipRole=role;await page.goto(base,{waitUntil:'domcontentloaded'});
  if(role==='admin')await desk.waitFor();
  else {
   await page.getByRole('heading',{name:'حساب الموظف',exact:true}).waitFor();
   assert.equal(await desk.count(),0,'Store tools are not exposed to '+role);
   assert.equal(await page.getByRole('link',{name:'فتح مساحة العمل'}).getAttribute('href'),({accountant:'/payments',inventory:'/inventory',sales:'/orders',support:'/support',content:'/content'})[role]);
  }
  await page.goto(base+'/account');
  const quick=page.getByRole('navigation',{name:'التنقل السريع'});await quick.waitFor();assert.ok(await quick.getByRole('link',{name:'الرئيسية'}).isVisible());
  assert.equal(await quick.getByRole('link',{name:'الموظفون',exact:true}).count(),0,'Non-owner staff shortcut');
  if(role==='sales')assert.ok(await quick.getByRole('link',{name:'الطلبات',exact:true}).isVisible());
  if(role==='accountant'){assert.ok(await quick.getByRole('link',{name:'المالية',exact:true}).isVisible());assert.ok(await quick.getByRole('link',{name:'التحصيل',exact:true}).isVisible());}
  if(role==='inventory')assert.ok(await quick.getByRole('link',{name:'الموردون',exact:true}).isVisible());
  if(role==='support'||role==='content'){assert.ok(await quick.getByRole('link',{name:'حسابي',exact:true}).isVisible());assert.equal(await quick.getByRole('link',{name:'الكتالوج',exact:true}).count(),0);const label=role==='support'?'خدمة العملاء':'المحتوى التسويقي';await quick.getByRole('link',{name:label,exact:true}).click();await page.getByRole('heading',{name:label,exact:true}).waitFor();await page.goto(base+'/payments',{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'حساب الموظف',exact:true}).waitFor();}
  assert.equal(await page.locator('link[rel=manifest]').getAttribute('href'),'/dashboard.webmanifest');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Role overflow '+role);
 }
 membershipRole='courier';await page.goto(base,{waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:'مهام التوصيل',exact:true}).waitFor();
 assert.equal(new URL(page.url()).pathname,'/courier');assert.equal(await page.locator('link[rel=manifest]').getAttribute('href'),'/dashboard.webmanifest');
 await page.getByRole('heading',{name:'لا توجد مهام توصيل حالياً'}).waitFor();const courierBar=page.getByRole('navigation',{name:'التنقل السريع'});await courierBar.waitFor();assert.equal(await courierBar.getByRole('link',{name:'مهامي',exact:true}).getAttribute('aria-current'),'page');assert.equal(await courierBar.getByRole('link').count(),4);assert.ok(await page.getByText('قيد التوصيل',{exact:true}).isVisible());const beforeCourier=courierRequests;holdCourier=true;courierGate=new Promise(resolve=>{releaseCourier=resolve});await courierBar.getByRole('link',{name:'العهدة',exact:true}).click();await until(()=>courierRequests>beforeCourier,'Held courier queue');await page.getByRole('status',{name:'جارٍ تحميل المحتوى'}).waitFor();assert.ok(await courierBar.isVisible());holdCourier=false;releaseCourier();await page.getByRole('heading',{name:'إجمالي عهدتك غير المسوّاة'}).waitFor();await courierBar.getByRole('link',{name:'مهامي',exact:true}).click();await page.getByRole('heading',{name:'لا توجد مهام توصيل حالياً'}).waitFor();await page.getByText('إعدادات التطبيق وتثبيته',{exact:true}).click();assert.ok(await page.getByRole('button',{name:'تثبيت تطبيق المندوب'}).isVisible());assert.equal(await page.locator('.admin-sidebar').count(),0);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Courier mobile overflow');
 await page.setViewportSize({width:1440,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Courier desktop overflow');
 for(const scenario of ['cod','prepaid','failed']){
  const failure=scenario==='failed',prepaid=scenario==='prepaid';
  courierFixture={order_id:fixtureId(901+courierWrites.length),status:'out_for_delivery',area_name:'عدن',recipient:'عميل الاختبار',phone:'777123456',details:'عنوان تجريبي',
   payment_method:prepaid?'manual_transfer':'cash_on_delivery',currency_code:'SAR',due_at_delivery:prepaid?'0':'304.00',collected_amount:null,settled_at:null,outcome_note:null,issued_at:'2026-12-07T00:00:00Z'};
  const orderId=courierFixture.order_id;
  await page.emulateMedia({colorScheme:failure?'dark':'light'});
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+'/courier?view=tasks',{waitUntil:'networkidle'});
  const job=page.locator('.courier-order').first();
  const action=name=>job.getByRole('button',{name,exact:true});
  const amount=job.locator('input[name=amount]'),note=job.locator('input[name=note]'),confirm=job.getByRole('checkbox');
  const submit=action(failure?'تسجيل تعذر التوصيل':'تسجيل التسليم');
  await action('تأكيد التسليم').click();
  if(failure){
   await amount.fill('304');await note.fill('مسودة فقط');await action('رجوع').click();await action('تعذر التوصيل').click();
   assert.equal(await note.inputValue(),'');
  }
  if(failure||prepaid){
   assert.equal(await amount.getAttribute('type'),'hidden');assert.equal(await amount.inputValue(),'0');
  }else{
   await amount.fill('٣٠٣');await job.getByText(/يجب أن يطابق/).waitFor();
   assert.ok(await submit.isDisabled());await amount.fill('٣٠٤٫٠٠');
  }
  const message=failure?'لم يرد العميل':'تسليم كامل';
  await note.fill(message);await confirm.click();
  if(scenario==='cod'){
   await amount.fill('٣٠٥');assert.ok(!(await confirm.isChecked()));assert.ok(await submit.isDisabled());
   await amount.fill('٣٠٤٫٠٠');await confirm.click();
  }
  await note.fill('تغيير الملاحظة');assert.ok(!(await confirm.isChecked()));
  await note.fill(message);await confirm.click();
  for(const width of [320,390,768,1440]){
   await page.setViewportSize({width,height:844});await submit.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'courier overflow '+width);
   if(width===390)await page.screenshot({path:join(output,'delivery-'+scenario+'.png')});
  }
  const n=courierWrites.length;
  await submit.click();
  await page.getByText('تم تسجيل نتيجة التوصيل.',{exact:true}).waitFor();
  assert.equal(courierWrites.length,n+1);
  assert.deepEqual(courierWrites[n],{p_order:orderId,p_outcome:failure?'delivery_failed':'delivered',p_amount:scenario==='cod'?'304.00':'0',p_note:message});
  console.log('PASS courier '+scenario+' one submit and four widths');
 }
 await page.emulateMedia({colorScheme:'light'});
 // A verified but unapproved session can only see its own application.
 membershipRole=null;applicationState='none';
 await page.setViewportSize({width:390,height:844});await page.goto(base,{waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:'طلب الانضمام إلى الفريق'}).waitFor();
 assert.equal(await page.locator('.admin-sidebar').count(),0);
 await page.locator('input[name=name]').fill('QA applicant');await page.locator('input[name=phone]').fill('777123456');
 await page.getByRole('button',{name:'إرسال طلب الانضمام'}).click();
 await page.getByRole('heading',{name:'حسابك قيد المراجعة'}).waitFor();
 assert.equal(applicationSubmissions,1);
 for(const path of ['/catalog','/staff','/orders','/courier']){
  await page.goto(base+path,{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'حسابك قيد المراجعة'}).waitFor();assert.equal(await page.locator('.admin-sidebar').count(),0);
 }
 applicationState='rejected';await page.getByRole('link',{name:'تحديث حالة الحساب'}).click();
 await page.getByRole('heading',{name:'لم يتم قبول طلب الانضمام'}).waitFor();assert.equal(await page.locator('input[name=name]').count(),0);
 applicationState='disabled';await page.getByRole('link',{name:'تحديث حالة الحساب'}).click();await page.getByRole('heading',{name:'الحساب معطّل'}).waitFor();
 membershipRole='courier';await page.getByRole('link',{name:'تحديث حالة الحساب'}).click();await page.getByRole('heading',{name:'مهام التوصيل',exact:true}).waitFor();
 // Owner decision: lock both actions while only the chosen submitter displays loading.
 membershipRole='owner';applicationState='pending';await page.goto(base+'/staff/applications',{waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:'QA applicant'}).waitFor();
 await page.getByRole('button',{name:'مراجعة طلب الانضمام',exact:true}).click();
 const applicationReview=page.getByRole('dialog',{name:'مراجعة طلب الانضمام',exact:true});await applicationReview.waitFor();
 assert.equal(decisionRequests,0,'Opening staff review must not grant access');
 await applicationReview.locator('select[name=role]').selectOption('courier');await applicationReview.locator('input[name=note]').fill('QA approval');
 await applicationReview.locator('[data-slot=checkbox][data-field-name=confirmed]').check();await applicationReview.getByRole('button',{name:'قبول وتعيين الدور'}).click();
 await until(()=>decisionRequests===1&&typeof releaseDecision==='function','Held approval RPC');
 const approve=page.getByRole('button',{name:'جارٍ الاعتماد…'}),reject=page.getByRole('button',{name:'رفض الطلب'});
 await approve.waitFor();assert.ok(await approve.isDisabled());assert.ok(await reject.isDisabled());assert.equal(await reject.getAttribute('aria-busy'),'false');
 releaseDecision();await page.getByText('تم تسجيل القرار.',{exact:true}).waitFor();await page.getByText('لا توجد طلبات معلقة.',{exact:true}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS: actual Next dashboard login pending, error recovery, rate-limit feedback, delayed navigation and authorized shell streaming before metrics.');
 }
}catch(error){await writeFile(join(output,'failure.txt'),String(error.stack??error));throw error;}
finally{
 releaseAuth?.();releaseMetrics?.();releaseUser?.();releaseDecision?.();releaseCatalog?.();releaseCourier?.();
 await browser?.close();
 if(child?.pid){try{process.kill(-child.pid,'SIGTERM')}catch{}}
 auth.closeAllConnections();await new Promise(resolve=>auth.close(resolve));
 await writeFile(join(output,'next.log'),logs);
}
