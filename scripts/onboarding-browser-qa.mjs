import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {readFile,stat,mkdir} from 'node:fs/promises';
import {resolve,join,extname,sep} from 'node:path';

const root=resolve(process.argv[2]??'apps/mobile/dist');
const tooling=process.env.OVERBACK_BROWSER_TOOL_DIR;
if(!tooling)throw Error('Set OVERBACK_BROWSER_TOOL_DIR to the isolated Playwright install');
const {chromium}=createRequire(join(resolve(tooling),'package.json'))('playwright');
const artifacts=resolve(process.env.OVERBACK_BROWSER_ARTIFACTS??'/tmp/overback-browser-qa');
await mkdir(artifacts,{recursive:true});
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.otf':'font/otf','.webp':'image/webp'};
const server=createServer(async(req,res)=>{
 try{
  const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
  const file=resolve(root,'.'+path);
  if(file!==root&&!file.startsWith(root+sep)){res.writeHead(403).end();return;}
  const candidates=path==='/'?[join(root,'index.html')]:[file,file+'.html',join(file,'index.html')];
  for(const candidate of candidates){
   if(!(await stat(candidate).catch(()=>null))?.isFile())continue;
   res.writeHead(200,{'Content-Type':mime[extname(candidate)]??'application/octet-stream','Cache-Control':'no-store'});
   res.end(await readFile(candidate));return;
  }
  res.writeHead(404).end('Not found');
 }catch{res.writeHead(500).end('Static server error');}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const titles=['كل ما تحتاجه، في مكان واحد','اعثر على ما يعجبك بسهولة','من منطقتك إلى باب منزلك','جاهز لتبدأ التسوّق؟'];
const key='overback.onboarding.v1';
const removedIntroKickers=['تسوّق بطريقتك','اختيار أسهل','أقرب إليك','تجربة مريحة'];
async function checkIntroLayout(page){
 const art=page.getByTestId('onboarding-illustration');await art.waitFor();
 const box=await art.boundingBox(),width=page.viewportSize().width;
 assert.ok(box&&box.width>=Math.min(width-12,450),'Illustration should use nearly the full screen width');
 assert.ok(box.height>=Math.min(width*.72,300),'Illustration should occupy substantial vertical space');
 for(const label of removedIntroKickers)assert.equal(await page.getByText(label,{exact:true}).count(),0,'Redundant intro kicker removed');
 const next=page.getByRole('button',{name:/^(التالي|ابدأ التسوّق)$/});const action=await next.boundingBox();assert.ok(action&&action.y>=0&&action.y+action.height<=page.viewportSize().height+1,'Primary action remains in viewport');
 await noOverflow(page);
}
let browser;
const failures=[];
let passed=0;
async function visible(page,text){
 await page.getByText(text,{exact:true}).first().waitFor({state:'visible',timeout:20000});
}
async function buttonReady(page,text){await page.getByRole('button',{name:text,exact:true}).waitFor({state:'visible',timeout:10000});}
async function button(page,text){await page.getByRole('button',{name:text,exact:true}).click({timeout:15000});}
async function completed(page){return page.evaluate(k=>JSON.parse(localStorage.getItem(k)??'null')?.state?.completed===true,key);}
async function noOverflow(page){assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Horizontal overflow');}
async function run(name,viewport,fn,fixture=false){
 const context=await browser.newContext({viewport,locale:'ar-YE',isMobile:true,hasTouch:true,reducedMotion:viewport.width===320?'reduce':'no-preference'});
 // Guest and commerce fixtures never contact a live service.
 const state=fixture?await installCommerceFixture(context,fixture==='first-guest'):null;
 if(!fixture)await context.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 const page=await context.newPage();const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 try{await fn(page,state);assert.deepEqual(errors,[],'Uncaught browser errors');passed++;console.log('PASS '+name);}
 catch(error){await page.screenshot({path:join(artifacts,name+'-failure.png'),fullPage:true,timeout:10000}).catch(()=>{});const detail=String(error?.message??error).replace(/\s+/g,' ').slice(0,500);const location=String(error?.stack??'').split('\n').find(line=>line.includes('/scripts/onboarding-browser-qa.mjs:')&&!line.includes('at visible ')&&!line.includes('at button ')&&!line.includes('at run '))?.trim()??'';failures.push({name,detail,location});console.error('FAIL '+name+': '+detail+' '+location);}
 finally{await context.close();}
}
// Only this isolated Chromium context receives synthetic responses. Never contact live Supabase.
const fid=n=>'507eb380-0000-4000-8000-'+String(n).padStart(12,'0');
const fixtureRegion=fid(1),fixtureUser=fid(2),fixtureArea=fid(3),fixtureAddress=fid(4);
const fixtureCategories=[1,2,3].map((n,i)=>({id:fid(10+n),name_ar:'قسم الاختبار '+n,sort_order:i,image_url:null}));
const fixtureOffers=[1,2,3,4].map(n=>({variant_id:fid(20+n),product_id:fid(30+n),category_id:fixtureCategories[(n-1)%3].id,category_name:fixtureCategories[(n-1)%3].name_ar,product_name:'منتج الاختبار '+n,variant_name:'قياسي',description:'',image_url:null,region_id:fixtureRegion,currency_code:'YER',price_yer:'1000',display_price:'1000',rate_id:null,in_stock:true}));
const fixtureBanners=[1,2].map(n=>({id:fid(60+n),title:'حملة الاختبار '+n,subtitle:'عرض تجريبي معزول',image_url:'https://overback-qa.invalid/qa-banner.png',desktop_image_url:null,cta:'استكشف القسم '+n,target_kind:'category',product_id:null,category_id:fixtureCategories[n-1].id,region_id:null,sort_order:n,active:true,starts_at:null,ends_at:null}));
const samplePng=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lfsAAAAASUVORK5CYII=','base64');
const sampleImage={name:'test.png',mimeType:'image/png',buffer:samplePng};
async function openReceipt(page,state,capture=false){
  await page.goto(base+'/cart');await button(page,'إتمام الطلب');await page.waitForURL('**/checkout');
  await visible(page,'عنوان التوصيل');await page.getByRole('radio',{name:/مستلم الاختبار/}).click();
  await visible(page,'مراجعة المبلغ');await noOverflow(page);
  await page.screenshot({path:join(artifacts,'checkout-price-review-360.png')});
  await button(page,'متابعة إلى الدفع');await visible(page,'اختر طريقة الدفع');
  await page.getByRole('radio',{name:/بنك الاختبار المعزول/}).click();await noOverflow(page);
  if(capture)await page.screenshot({path:join(artifacts,'checkout-transfer-confirm-360.png')});
  await button(page,'تأكيد الطلب');await page.waitForURL(/\/checkout-result\?order=/);assert.equal(new URL(page.url()).searchParams.get('order'),state.orderId);
  await visible(page,'بانتظار الإيصال');await page.getByRole('button',{name:'اختيار لقطة شاشة الإيصال',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'إرسال إثبات الدفع',exact:true}).isEnabled(),false);
  await noOverflow(page);if(capture)await page.screenshot({path:join(artifacts,'checkout-transfer-receipt-360.png')});
}
async function installCommerceFixture(context,firstGuest=false){
 const expires_at=Math.floor(Date.now()/1000)+3600;
 const orderId=fid(50),holdId=fid(51),destinationId=fid(52);
 const quote={region_id:fixtureRegion,address_id:fixtureAddress,currency:'YER',rate_id:null,yer_per_unit:'1',lines:[{variant_id:fixtureOffers[0].variant_id,quantity:1,unit_yer:'1000',unit_display:'1000'}],products_yer:'1000',delivery_yer:'500',total_yer:'1500',products_display:'1000',delivery_display:'500',total_display:'1500',reserved:false};
 const netQuote={...quote,lines:quote.lines.map(l=>({...l,unit_yer:'900',unit_display:'900'})),products_yer:'900',products_display:'900',total_yer:'1400',total_display:'1400'};
 const couponPreview={simulation_only:true,campaign_id:fid(111),campaign_kind:'percentage',campaign_amount:'10',currency:'YER',minor_factor:1,products_discount_yer:'100',delivery_discount_yer:'0',products_discount_display_minor:'100',delivery_discount_display_minor:'0',net_total_yer:'1400',net_total_display_minor:'1400',line_discounts:[{variant_id:fixtureOffers[0].variant_id,discount_yer:'100',discount_display_minor:'100'}]};
 const destination={id:destinationId,kind:'bank',provider:'بنك الاختبار المعزول',beneficiary:'مستفيد الاختبار',account_number:'QA-NOT-PAYABLE',currency_code:'YER',region_id:fixtureRegion,instructions:'اختبار فقط، لا تحول أموالاً.',active:true,logo_path:null};
 const ticket={id:fid(81),order_id:null,subject:'تذكرة الاختبار',state:'closed',created_at:'2026-12-07T00:00:00Z',updated_at:'2026-12-07T00:00:00Z'};
 const state={sections:[],sectionReads:0,information:[{slug:'privacy',revision_id:fid(99),title:'خصوصية الاختبار',body:'النص المنشور للاختبار',published_at:'2026-12-08T00:00:00Z'}],deletion:{state:'none',id:null,requested_at:null},deletionWrites:[],exchange:null,exchangeWrites:[],referral:{code:null,referred:false,can_claim:true,invited_count:0,delivered_count:0},referralWrites:[],hideOffers:false,placeFailure:null,placeAttempts:0,supportReads:0,threadReads:0,notificationReads:0,inbox:[{event_key:'support:'+ticket.id,kind:'support',target_id:ticket.id,status:'closed',created_at:'2026-12-07T00:00:00Z',is_read:false}],orderId,hold:null,order:null,proof:false,status:'awaiting_proof',reference:null,calls:[],violations:[],shopping:{revision:null,cart:[{variantId:fixtureOffers[0].variant_id,quantity:1}],favorites:fixtureOffers.map(o=>o.variant_id)},shoppingWrites:[],forceConflict:false,dropShoppingReply:false};
 state.seedDelivered=()=>{state.order={id:orderId,customer_id:fixtureUser,status:'delivered',payment_method:'cash_on_delivery',currency_code:'YER',quote,address_snapshot:{address_id:fixtureAddress,recipient:'مستلم الاختبار',phone:'777000000',details:'عنوان الاختبار',area_id:fixtureArea,area_name:'حي الاختبار',region_id:fixtureRegion,region_name:'منطقة الاختبار'},created_at:new Date().toISOString(),customer_order_lines:[{variant_id:fixtureOffers[0].variant_id,product_name:fixtureOffers[0].product_name,variant_name:'قياسي',sku:'QA-1',quantity:1}]};};
 const user={id:fixtureUser,aud:'authenticated',role:'authenticated',email:'qa@example.invalid',email_confirmed_at:'2026-12-07T00:00:00Z',created_at:'2026-12-07T00:00:00Z',app_metadata:{provider:'email'},user_metadata:{}};
 const jwt=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url')+'.'+Buffer.from(JSON.stringify({sub:fixtureUser,aud:'authenticated',role:'authenticated',exp:expires_at})).toString('base64url')+'.fixture';
 if(!firstGuest)await context.addInitScript(({user,jwt,expires_at,region,offers})=>{
  const set=(k,state)=>localStorage.setItem(k,JSON.stringify({state,version:0}));
  set('overback.onboarding.v1',{completed:true});set('overback.catalog.v1',{regionId:region,currency:'YER',favorites:[offers[3].variant_id]});set('overback.cart.v1',{lines:[{variantId:offers[3].variant_id,quantity:9}]});
  localStorage.setItem('sb-overback-qa-auth-token',JSON.stringify({access_token:jwt,refresh_token:'fixture-refresh',token_type:'bearer',expires_in:3600,expires_at,user}));
 },{user,jwt,expires_at,region:fixtureRegion,offers:fixtureOffers});
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin===base)return route.continue();
  if(url.origin!=='https://overback-qa.invalid')return route.abort();
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS','content-type':'application/json'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(url.pathname==='/qa-banner.png')return route.fulfill({status:200,headers:{'content-type':'image/png'},body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lfsAAAAASUVORK5CYII=','base64')});
  const endpoint=url.pathname.split('/').at(-1);
  const method=route.request().method();
  const body=route.request().postData();
  const respond=(data,status=200)=>route.fulfill({status,headers,body:JSON.stringify(data)});
  const fail=message=>{state.violations.push(message);return respond({message,code:'QA_INVALID_REQUEST'},400)};
  if(url.pathname==='/storage/v1/object/list/customer-avatars'&&method==='POST'){
   if(JSON.parse(body).prefix!==fixtureUser)return fail('avatar owner mismatch');
   return respond([]);
  }
  if(endpoint==='overback_support_image_ids'){
   if(JSON.parse(body).p_ticket!==ticket.id)return fail('attachment ticket mismatch');
   return respond(state.attachment?[fid(82)]:[]);
  }
  if(url.pathname==='/storage/v1/object/support-images/'+ticket.id+'/'+fid(82)+'/image'){
   if(method!=='POST'||!state.openThread||state.attachment||!route.request().postDataBuffer()?.equals(samplePng))return fail('unexpected attachment');
   state.attachment=true;return respond({Key:'support-images/'+ticket.id+'/'+fid(82)+'/image'});
  }
  if(endpoint==='overback_receipt_draft'){
   assert.deepEqual(JSON.parse(body),{p_order:orderId,p_user:fixtureUser});state.versioned=true;
   return respond({status:state.status,path:state.proof?orderId+'/receipt':null,remaining:3});
  }
  if(endpoint==='overback_transfer_correction_status'){
   assert.deepEqual(JSON.parse(body),{p_order:orderId});state.canCorrect=true;
   return respond(state.correction??null);
  }
  if(endpoint==='overback_reserve_corrected_receipt'){
   const p=JSON.parse(body);assert.equal(p.p_order,orderId);assert.match(p.p_operation,/^[a-f0-9-]{36}$/);
   if(!state.correction||state.correction.completed||state.correctedUpload)return fail('unexpected replacement');
   state.reservation=p.p_operation;return respond(orderId+'/receipt-v1');
  }
  if(url.pathname==='/storage/v1/object/payment-receipts/'+orderId+'/receipt-v1'){
   if(!state.reservation||method!=='POST'||state.correctedUpload||!route.request().postDataBuffer().equals(samplePng))return fail('unexpected correction upload');
   state.correctedUpload=true;state.correction.latest_path=orderId+'/receipt-v1';state.correction.remaining=2;
   return respond({Key:'payment-receipts/'+state.correction.latest_path});
  }
  if(endpoint==='overback_submit_corrected_receipt'){
   assert.deepEqual(JSON.parse(body),{p_order:orderId,p_reference:'QA-456',p_path:orderId+'/receipt-v1'});
   if(!state.correctedUpload||state.correction.completed)return fail('unexpected correction submission');
   state.correction.completed=true;state.reference='QA-456';return respond(true);
  }
  if(url.pathname.startsWith('/storage/v1/object/payment-receipts/')){
   if(method!=='POST'||!state.order||state.order.payment_method!=='manual_transfer'||state.proof||url.pathname!=='/storage/v1/object/payment-receipts/'+orderId+'/receipt')return fail('invalid receipt upload');
   const bytes=route.request().postDataBuffer();
   if(!bytes||bytes.length>2*1024*1024)return fail('invalid receipt size');
   if(state.previewHash){
    if(route.request().headers()['content-type']!=='image/jpeg'||createHash('sha256').update(bytes).digest('hex')!==state.previewHash)return fail('receipt differs from approved JPEG');
   }else if(!bytes.equals(samplePng))return fail('expected unchanged PNG receipt bytes');
   state.proof=true;state.calls.push('upload');return respond({Key:'payment-receipts/'+orderId+'/receipt'});
  }
  if(endpoint==='overback_support_ticket_page'){state.supportReads++;return respond([ticket]);}
  if(endpoint==='overback_support_ticket_thread'){const p=JSON.parse(body??'{}');if(p.p_ticket!==ticket.id||p.p_staff!==false)return fail('support thread mismatch');state.threadReads++;if(state.openThread)return respond({...ticket,state:'open',messages:[{id:fid(82),sender:'customer',body:'رسالة تجريبية',created_at:ticket.created_at}]});return respond({...ticket,messages:[{id:fid(82),sender:'staff',body:'رد الاختبار',created_at:ticket.created_at}]});}
  if(endpoint==='overback_notification_inbox')return respond(state.inbox);
  if(endpoint==='overback_read_notification'){const p=JSON.parse(body??'{}');if(p.p_key!==state.inbox[0]?.event_key)return fail('notification key mismatch');state.notificationReads++;state.inbox=state.inbox.map(n=>({...n,is_read:true}));return respond(true);}
  if(endpoint==='overback_my_partial_return_options'){
   if(JSON.parse(body).p_order!==orderId)return fail('wrong return order');
   return respond(state.partialScenario&&!state.partialStatus?[{variant_id:fixtureOffers[0].variant_id,product_name:'منتج الاختبار',variant_name:'قياسي',quantity:3,unit_display:'1000.00'}]:[]);
  }
  if(endpoint==='overback_request_my_partial_return'){
   const p=JSON.parse(body);state.partialWrites.push(p);
   if(p.p_order!==orderId||p.p_lines.length!==1||p.p_lines[0].variant_id!==fixtureOffers[0].variant_id||p.p_lines[0].quantity!==2||p.p_reason!=='قطعتان تالفتان')return fail('partial payload mismatch');
   if(state.partialWrites.length===1&&state.partialScenario==='rejected')return respond({code:'22023',message:'return_policy_ineligible'},400);
   if(state.partialWrites.length===1&&state.partialScenario==='offline')return route.abort('failed');
   state.partialStatus='requested';
   if(state.partialScenario==='lost')return route.abort('failed');
   return respond(fid(508));
  }
  if(endpoint==='overback_my_return_summaries'){
   const p=JSON.parse(body??'{}');if(!state.order||!p.p_orders?.includes(orderId))return fail('return summary identity');
   if(state.partialScenario)return respond([{order_id:orderId,return_id:state.partialStatus?fid(508):null,currency_code:'YER',refund_amount:state.partialStatus?'2000.00':'3000.00',status:state.partialStatus??null,eligible:!state.partialStatus,review_note:null}]);
   return respond([{order_id:orderId,return_id:state.exchange?.return_id??null,currency_code:'YER',refund_amount:'1000',status:state.exchange?'requested':null,eligible:!state.exchange,review_note:null}]);
  }
  if(endpoint==='overback_exchange_rows'){
   const p=JSON.parse(body??'{}');if(p.p_actor!==fixtureUser||p.p_order!==orderId||p.p_staff!==false)return fail('exchange owner mismatch');
   return respond(state.exchange?[state.exchange]:[]);
  }
  if(endpoint==='overback_request_exchange'){
   const p=JSON.parse(body??'{}');if(p.p_actor!==fixtureUser||p.p_order!==orderId||p.p_reason!=='QA سبب الاستبدال'||p.p_desired!=='QA المنتج البديل')return fail('exchange request mismatch');
   state.exchangeWrites.push(p);state.exchange={return_id:fid(97),order_id:orderId,desired:p.p_desired,created_at:new Date().toISOString(),replacement_order_id:null,status:'requested'};return respond(state.exchange.return_id);
  }
  if(endpoint==='home_product_sections'){state.sectionReads++;return respond(state.sections);}
  if(endpoint==='store_information_pages')return respond(state.information);
  if(endpoint==='overback_own_account_sessions'){const p=JSON.parse(body??'{}');if(p.p_actor!==fixtureUser||p.p_page!==0)return fail('session list actor/page mismatch');return respond([{id:fid(191),current:true,platform:'android',created_at:'2026-12-08T10:00:00Z',updated_at:'2026-12-09T10:00:00Z'},{id:fid(192),current:false,platform:'windows',created_at:'2026-12-08T10:00:00Z',updated_at:null}]);}
  if(endpoint==='overback_account_deletion'){
   const p=JSON.parse(body??'{}');if(p.p_expected_actor!==fixtureUser)return fail('privacy actor mismatch');
   if(p.p_action==='state')return respond(state.deletion);
   state.deletionWrites.push(p);
   if(p.p_action==='request'){if(!['requested','reviewing'].includes(state.deletion.state))state.deletion={state:'requested',id:fid(98),requested_at:new Date().toISOString()};return respond(state.deletion);}
   if(p.p_action==='cancel'&&p.p_request===state.deletion.id){state.deletion.state='cancelled';return respond(state.deletion);}
   return fail('invalid privacy action');
  }
  if(endpoint==='overback_customer_referral'){
   const p=JSON.parse(body??'{}');if(p.p_actor!==fixtureUser)return fail('referral owner mismatch');
   if(p.p_action==='state')return respond(state.referral);
   state.referralWrites.push(p);
   if(p.p_action==='create'){state.referral.code='A'.repeat(32);return respond(state.referral);}
   if(p.p_action==='claim'&&p.p_code==='B'.repeat(32)){state.referral.referred=true;state.referral.can_claim=false;return respond(state.referral);}
   return respond({code:'22023',message:'referral_code_unavailable'},400);
  }
  if(endpoint==='customer_profiles')return respond({display_name:'عميل الاختبار'});
  if(endpoint==='overback_shopping_state'){
   const p=JSON.parse(body??'{}');if(p.p_user!==fixtureUser)return fail('shopping owner mismatch');return respond(state.shopping);
  }
  if(endpoint==='overback_save_shopping_state'){
   const p=JSON.parse(body??'{}');if(p.p_user!==fixtureUser||!Array.isArray(p.p_cart)||!Array.isArray(p.p_favorites)||typeof p.p_operation!=='string')return fail('shopping write contract');
   state.shoppingWrites.push(p);
   if(state.forceConflict){state.forceConflict=false;state.shopping={...state.shopping,revision:fid(90),cart:[{variantId:fixtureOffers[0].variant_id,quantity:4}]};}
   if(p.p_operation===state.shopping.revision)return respond({status:'applied',state:state.shopping});
   if(p.p_expected!==state.shopping.revision)return respond({status:'conflict',state:state.shopping});
   state.shopping={revision:p.p_operation,cart:p.p_cart,favorites:p.p_favorites};if(state.dropShoppingReply){state.dropShoppingReply=false;return route.abort('failed');}return respond({status:'applied',state:state.shopping});
  }
  if(endpoint==='overback_active_checkout_v2'){const p=JSON.parse(body??'{}');if(p.p_user!==fixtureUser)return fail('active checkout actor');return respond(state.hold);}
  if(endpoint==='overback_store_pickup'){
   const i=JSON.parse(body).p_input,point={location:'موقع الاستلام للاختبار',hours:'09–18'};
   if(i.action==='mine')return respond([]);
   if(i.action==='point')return respond(point);
   if(i.action==='quote')return respond({...point,request:fid(97),quote:{total_display:'100',lines:i.lines.map(l=>({...l,unit_display:'100',product_name:'منتج الاختبار',variant_name:'قياسي'}))}});
   return fail('unexpected pickup action');
  }
  if(endpoint==='overback_automatic_coupon_quote'){const p=JSON.parse(body??'{}');if(p.p_user!==fixtureUser||p.p_address!==fixtureAddress||p.p_currency!=='YER'||JSON.stringify(p.p_lines)!==JSON.stringify([{variant_id:fixtureOffers[0].variant_id,quantity:1}]))return fail('automatic coupon quote identity');if(!state.automaticCoupon)return respond(null);state.calls.push('automatic-quote');return respond({code:'QA10',quote:{base_quote:quote,preview:couponPreview,net_quote:netQuote}});}
  if(endpoint==='overback_live_coupon_quote'){const p=JSON.parse(body??'{}');if(p.p_user!==fixtureUser||p.p_address!==fixtureAddress||p.p_currency!=='YER'||p.p_lines?.length!==1||p.p_lines[0].variant_id!==fixtureOffers[0].variant_id||p.p_lines[0].quantity!==1)return fail('coupon quote identity');if(p.p_code!=='QA10')return respond({code:'22023',message:'coupon_unavailable'},400);state.calls.push('coupon-quote');return respond({base_quote:quote,preview:couponPreview,net_quote:netQuote});}
  if(endpoint==='overback_reserve_live_coupon'){const p=JSON.parse(body??'{}');if(state.hold||state.order||p.p_user!==fixtureUser||p.p_address!==fixtureAddress||p.p_currency!=='YER'||p.p_code!=='QA10'||p.p_base?.total_yer!=='1500'||p.p_preview?.net_total_yer!=='1400'||p.p_lines?.[0]?.variant_id!==fixtureOffers[0].variant_id)return fail('coupon reservation mismatch');if(state.couponReservationChanged){state.couponReservationChanged=false;return respond({message:'coupon_quote_changed',code:'22023'},400);}state.hold={hold_id:holdId,expires_at:new Date(Date.now()+600000).toISOString(),quote:netQuote,coupon:{code:'QA10',base_quote:quote},active:true};state.calls.push('coupon-reserve');return respond(state.hold);}
  if(endpoint==='overback_place_live_coupon_order'){const p=JSON.parse(body??'{}');if(state.order||!state.hold?.coupon||p.p_user!==fixtureUser||p.p_hold!==holdId||p.p_destination!==null||p.p_expected_net?.total_yer!=='1400')return fail('coupon conversion mismatch');state.seedDelivered();state.order.status='pending_confirmation';state.order.quote=netQuote;state.hold=null;state.calls.push('coupon-place-cod');return respond(orderId);}
  if(endpoint==='overback_checkout_quote'){
   const p=JSON.parse(body??'{}');
   if(p.p_address!==fixtureAddress||p.p_currency!=='YER'||JSON.stringify(p.p_lines)!==JSON.stringify([{variant_id:fixtureOffers[0].variant_id,quantity:1}]))return fail('quote identity');
   state.calls.push('quote');return respond(quote);
  }
  if(endpoint==='overback_reserve_checkout'){
   const p=JSON.parse(body??'{}');
   if(state.hold||state.order||p.p_address!==fixtureAddress||p.p_currency!=='YER'||p.p_expected_quote?.total_yer!=='1500'||p.p_lines?.[0]?.variant_id!==fixtureOffers[0].variant_id)return fail('invalid reservation');
   state.hold={hold_id:holdId,expires_at:new Date(Date.now()+600000).toISOString(),quote,active:true};
   state.calls.push('reserve');return respond(state.hold);
  }
  if(endpoint==='overback_place_transfer_order'||endpoint==='overback_place_cod_order'){
   const p=JSON.parse(body??'{}'),transfer=endpoint==='overback_place_transfer_order';
   if(!state.hold||state.order||p.p_hold!==holdId||(transfer&&p.p_destination!==destinationId))return fail('invalid or duplicate order');
    state.placeAttempts++;
    if(state.placeFailure)return respond({message:state.placeFailure,code:'P0001',details:null,hint:null},400);
   state.order={id:orderId,customer_id:fixtureUser,status:'pending_confirmation',payment_method:transfer?'manual_transfer':'cash_on_delivery',currency_code:'YER',quote,address_snapshot:{address_id:fixtureAddress,recipient:'مستلم الاختبار',phone:'777000000',details:'عنوان الاختبار',area_id:fixtureArea,area_name:'حي الاختبار',region_id:fixtureRegion,region_name:'منطقة الاختبار'},created_at:new Date().toISOString(),customer_order_lines:[{variant_id:fixtureOffers[0].variant_id,product_name:fixtureOffers[0].product_name,variant_name:'قياسي',sku:'QA-1',quantity:1}]};
   state.hold=null;state.calls.push(transfer?'place-transfer':'place-cod');if(state.dropOrderReply){state.dropOrderReply=false;return route.abort('failed')}return respond(orderId);
  }
  if(endpoint==='overback_submit_transfer'||endpoint==='overback_submit_transfer_receipt'){
   const p=JSON.parse(body??'{}');
   if(state.versioned){
    assert.equal(endpoint,'overback_submit_transfer_receipt');assert.equal(p.p_user,fixtureUser);assert.equal(p.p_path,orderId+'/receipt');
   }
   if(!state.proof||state.status!=='awaiting_proof'||p.p_order!==orderId||p.p_reference!=='QA-123')return fail('invalid or duplicate proof submission');
   state.reference=p.p_reference;state.status='submitted';state.calls.push('submit');return respond(state.status);
  }
  if(endpoint==='overback_my_failed_refunds'){
   assert.deepEqual(JSON.parse(body).p_orders,[orderId]);state.refundReads=(state.refundReads??0)+1;
   if(state.refund==='unavailable')return respond({message:'QA unavailable'},400);
   return respond(state.refund?[{order_id:orderId,amount:'1500.000000',currency_code:'YER',status:state.refund}]:[]);
  }
  if(endpoint==='customer_orders'){if(url.searchParams.has('hold_id')&&state.holdLookupFailure){state.holdLookupFailures=(state.holdLookupFailures??0)+1;return respond({message:'QA lookup unavailable',code:'QA503'},503);}if(url.searchParams.has('hold_id'))return respond(state.order&&url.searchParams.get('customer_id')==='eq.'+fixtureUser&&url.searchParams.get('hold_id')==='eq.'+holdId?{id:state.order.id,customer_id:fixtureUser}:null);return respond(state.order&&url.searchParams.get('customer_id')==='eq.'+fixtureUser&&(!url.searchParams.has('id')||url.searchParams.get('id')==='eq.'+orderId)?[state.order]:[]);}
  if(endpoint==='order_transfers'){
   if(url.searchParams.get('select')?.includes('customer_orders!inner'))return respond(state.previousTransfers??[]);
   const {kind,provider,beneficiary,account_number,instructions,currency_code,logo_path}=destination;
   const transfer={order_id:orderId,destination_id:destinationId,destination_snapshot:{kind,provider,beneficiary,account_number,instructions,currency_code,logo_path},currency_code:'YER',expected_amount:'1500',status:state.status,proof_due_at:new Date(Date.now()+3600000).toISOString(),receipt_path:state.correction?.completed?state.correction.latest_path:state.proof?orderId+'/receipt':null,customer_reference:state.reference,verified_reference:state.status==='verified'?'QA-123':null,verified_amount:state.status==='verified'?'1500':null,review_note:null};
   return respond(state.order?.payment_method==='manual_transfer'&&url.searchParams.get('order_id')==='eq.'+orderId?[transfer]:[]);
  }
  if(state.hideOffers&&(endpoint==='catalog_offers'||endpoint==='catalog_offers_with_attributes'))return respond([]);
   if(state.pageFeed&&endpoint==='catalog_offers'&&!url.searchParams.has('product_id')&&url.searchParams.has('offset')){const offset=Number(url.searchParams.get('offset')),limit=Number(url.searchParams.get('limit')??25);state.feedOffsets.push(offset);return respond(state.pageFeed.slice(offset,offset+limit));}
   if(endpoint==='catalog_offers'&&url.searchParams.has('variant_id')){const filter=url.searchParams.get('variant_id');const rows=state.favoriteFeed??(state.extraVariant?[...fixtureOffers,{...fixtureOffers[0],variant_id:fid(299),variant_name:'خيار إضافي'}]:fixtureOffers);const matched=rows.filter(o=>filter.includes(o.variant_id));if(state.favoriteFeed)state.favoriteReads.push(matched.length);return respond(matched.map(o=>state.changedPrice&&o.variant_id===fixtureOffers[0].variant_id?{...o,price_yer:'1300',display_price:'1300'}:o));}
   if(endpoint==='catalog_variants'&&url.searchParams.get('select')?.includes('catalog_products!inner')){if(state.hidePreview)return respond([]);const filter=url.searchParams.get('id')??'';return respond((state.favoriteFeed??fixtureOffers).filter(o=>filter.includes(o.variant_id)).map(o=>({id:o.variant_id,name_ar:o.variant_name,catalog_products:{name_ar:o.product_name,image_url:o.image_url}})));}
   if(endpoint==='catalog_offers'&&url.searchParams.has('product_id')){
    const filter=url.searchParams.get('product_id');
    if(filter.startsWith('in.'))return respond(fixtureOffers.filter(o=>filter.includes(o.product_id)));
    const rows=fixtureOffers.filter(o=>'eq.'+o.product_id===filter);
    if(state.extraVariant&&rows[0]?.product_id===fixtureOffers[0].product_id)return respond([...rows,{...rows[0],variant_id:fid(299),variant_name:'خيار إضافي'}]);
    return respond(rows);
   }
   if(endpoint==='catalog_products'&&url.searchParams.get('select')==='id')return respond(fixtureOffers.map(o=>({id:o.product_id})));
   if(endpoint==='overback_product_review_summary')return respond({count:'2',average:'4.5'});
   if(endpoint==='overback_product_review_page')return respond([]);
   if(endpoint==='catalog_products'&&url.searchParams.has('id'))return respond({id:url.searchParams.get('id').slice(3),gallery_urls:state.productGallery?['https://overback-qa.invalid/qa-banner.png','https://overback-qa.invalid/qa-banner.png?view=2']:[],specifications:state.productGallery?['المادة: اختبار','المقاس: قياسي']:[]});
   if(endpoint==='delivery_areas'&&url.searchParams.get('select')?.includes('fee_yer'))return respond([{id:fixtureArea,name_ar:'حي الاختبار',fee_yer:'500'}]);
  const responses={user,pricing_regions:[{id:fixtureRegion,name_ar:'منطقة الاختبار'}],catalog_categories:fixtureCategories,home_banners:fixtureBanners,currencies:[{code:'YER',name_ar:'ريال يمني'}],current_exchange_rates:[],catalog_offers:fixtureOffers,catalog_offers_with_attributes:fixtureOffers,delivery_areas:[{id:fixtureArea,name_ar:'حي الاختبار',region_id:fixtureRegion}],customer_addresses:[{id:fixtureAddress,area_id:fixtureArea,recipient:'مستلم الاختبار',details:'عنوان الاختبار'}],overback_active_checkout:state.hold,overback_customer_checkout_ready:true,payment_destinations:[destination],overback_receipt_present:state.proof};
  return route.fulfill({status:200,headers,body:JSON.stringify(Object.hasOwn(responses,endpoint)?responses[endpoint]:[])});
 });
 return state;
}
async function sameRow(a,b,label,minWidth=100){
 await a.waitFor();await b.waitFor();
 const x=await a.boundingBox(),y=await b.boundingBox();
 assert.ok(x&&y,label+' bounds');
 assert.ok(Math.abs(x.y-y.y)<3,label+' must share a row');
 assert.ok(x.x>=y.x+y.width-2||y.x>=x.x+x.width-2,label+' must not overlap');
 assert.ok(x.width>minWidth&&y.width>minWidth&&Math.abs(x.width-y.width)<3,label+' balanced columns');
}
try{
 browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
 await run('native-browser-install-metadata',{width:390,height:844},async page=>{
  await page.goto(base+'/');
  await visible(page,titles[0]);
  assert.equal(await page.locator('link[rel="manifest"]').count(),1);
  assert.equal(await page.locator('link[rel="manifest"]').getAttribute('href'),'/manifest.json');
  assert.equal(await page.title(),'أوفر باك');
  const response=await page.request.get(base+'/manifest.json');assert.equal(response.ok(),true);
  const manifest=await response.json();
  assert.equal(manifest.name,'أوفر باك');assert.equal(manifest.short_name,'أوفر باك');
  assert.equal(manifest.lang,'ar');assert.equal(manifest.dir,'rtl');assert.equal(manifest.display,'standalone');
  assert.equal(manifest.id,'/');assert.equal(manifest.scope,'/');assert.equal(manifest.start_url,'/');
  for(const size of ['192x192','512x512']){
   const icon=manifest.icons.find(icon=>icon.sizes===size);assert.ok(icon,'Missing '+size+' install icon');
   assert.equal((await page.request.get(base+icon.src)).ok(),true);
  }
  assert.equal((await page.request.get(base+'/pwa/icon.png')).ok(),true);
  await page.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration('/'))?.active,{},{timeout:20000});
  assert.equal(await page.getByText('overback',{exact:true}).count(),0);
  // Browser chrome and real consent UI are not asserted in headless mode.
 });
 await run('first-launch-and-persist',{width:390,height:844},async page=>{
  await page.goto(base+'/');
  await visible(page,titles[0]);assert.equal(new URL(page.url()).pathname,'/onboarding');
  for(let i=0;i<titles.length;i++){
   await visible(page,titles[i]);await checkIntroLayout(page);
   await page.screenshot({path:join(artifacts,'intro-'+(i+1)+'.png')});
   if(i<titles.length-1)await button(page,'التالي');
  }
  await button(page,'ابدأ التسوّق');
  await page.getByTestId('welcome-screen').waitFor();assert.equal(await page.getByText('overback',{exact:true}).count(),0);assert.equal(new URL(page.url()).pathname,'/welcome');assert.equal(await completed(page),false);
  assert.equal(await page.getByRole('tablist').count(),0);await noOverflow(page);await page.screenshot({path:join(artifacts,'welcome-390.png')});
  await button(page,'المتابعة كضيف');
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)??'null')?.state?.completed===true,key);
  await visible(page,'أقسام التسوق');
  assert.equal(await page.getByLabel('البحث',{exact:true}).count(),0,'Home must not show an inline search field');await button(page,'فتح البحث');const search=page.getByTestId('home-search-modal').getByLabel('البحث',{exact:true});await search.waitFor();assert.ok((await search.boundingBox()).height>=44,'Search touch height');await noOverflow(page);await button(page,'إغلاق البحث');await page.getByTestId('home-search-modal').waitFor({state:'hidden'});
  await page.goto(base+'/');await visible(page,'أقسام التسوق');assert.equal(await completed(page),true);
  await page.getByRole('tab',{name:'السلة',exact:true}).click();await page.waitForURL('**/cart');await visible(page,'سلتك فارغة');await noOverflow(page);
  await page.getByRole('tab',{name:'المفضلة',exact:true}).click();await page.waitForURL('**/favorites');await noOverflow(page);assert.equal(await page.getByRole('tablist').count(),1,'single persistent tab bar');
  await page.goto(base+'/browse?q=phone');await visible(page,'نتائج البحث');await button(page,'فتح البحث');assert.equal(await page.getByLabel('البحث',{exact:true}).inputValue(),'phone');await noOverflow(page);await button(page,'إغلاق البحث');
  await page.getByRole('tab',{name:'الأقسام',exact:true}).click();await page.waitForURL('**/browse');
  await button(page,'فتح البحث');await page.getByLabel('البحث',{exact:true}).fill('بحث تجريبي');await button(page,'إغلاق البحث');
  await page.getByRole('tab',{name:'المفضلة',exact:true}).click();await page.waitForURL('**/favorites');
  await page.getByRole('tab',{name:'الأقسام',exact:true}).click();await page.waitForURL('**/browse');
  await button(page,'فتح البحث');assert.equal(await page.getByLabel('البحث',{exact:true}).inputValue(),'بحث تجريبي','tab retains local search input');await button(page,'إغلاق البحث');
  await page.goto(base+'/product?id=invalid');await visible(page,'رابط المنتج غير صالح');assert.equal(await page.getByRole('tablist').count(),0,'standalone product has no shop tabs');
  await page.goto(base+'/my-shop');await visible(page,'طلباتي');await noOverflow(page);
  // Screenshot-driven mobile UX: choose appearance without leaving account, with a compact RTL sheet.
  const appearance=page.getByRole('button',{name:/مظهر التطبيق/});await appearance.click();
  await page.getByRole('radio',{name:'داكن',exact:true}).waitFor();await noOverflow(page);
  await page.screenshot({path:join(artifacts,'account-appearance-sheet.png')});
  await page.getByRole('radio',{name:'داكن',exact:true}).click();await page.getByRole('button',{name:/مظهر التطبيق/}).waitFor();assert.equal(new URL(page.url()).pathname,'/my-shop');
  await noOverflow(page);await page.screenshot({path:join(artifacts,'account-dark.png')});
  await page.getByRole('button',{name:/مظهر التطبيق/}).click();await page.getByRole('radio',{name:'فاتح',exact:true}).click();await noOverflow(page);
  await page.getByRole('button',{name:/مظهر التطبيق/}).click();await page.getByRole('radio',{name:'النظام',exact:true}).click();await noOverflow(page);
  await page.goto(base+'/login?next=cart');await visible(page,'مرحباً بعودتك');await button(page,'متابعة التسوق كضيف');await page.waitForURL('**/cart');await visible(page,'سلتك فارغة');
  await page.goto(base+'/onboarding-preview');await visible(page,titles[0]);await button(page,'إغلاق المعاينة');
  await visible(page,'معرض المكونات');assert.equal(await completed(page),true);
  await page.goto(base+'/account');await visible(page,'مرحباً بعودتك');assert.equal(new URL(page.url()).pathname,'/login');
  await page.goto(base+'/checkout');await visible(page,'مرحباً بعودتك');assert.equal(new URL(page.url()).pathname,'/login');
  await page.goto(base+'/checkout-result?order=507eb380-0000-4000-8000-000000000001');await visible(page,'مرحباً بعودتك');assert.equal(new URL(page.url()).pathname,'/login');
 });
 await run('preview-does-not-complete-and-skip',{width:320,height:640},async page=>{
  await page.goto(base+'/onboarding-preview');await visible(page,titles[0]);await checkIntroLayout(page);
  await button(page,'التالي');await visible(page,titles[1]);await checkIntroLayout(page);
  await button(page,'السابق');await visible(page,titles[0]);await checkIntroLayout(page);
  await page.getByRole('button',{name:'الصفحة 4',exact:true}).click();await visible(page,titles[3]);await checkIntroLayout(page);
  await page.screenshot({path:join(artifacts,'intro-compact-final.png')});
  await button(page,'إغلاق المعاينة');await visible(page,'معرض المكونات');assert.equal(await completed(page),false);
  await page.goto(base+'/');await visible(page,titles[0]);await button(page,'تخطي');
  await page.getByTestId('welcome-screen').waitFor();await page.reload();await page.getByTestId('welcome-screen').waitFor();await noOverflow(page);
  await page.screenshot({path:join(artifacts,'welcome-320.png')});await button(page,'المتابعة كضيف');
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)??'null')?.state?.completed===true,key);
  await visible(page,'أقسام التسوق');await page.reload();await visible(page,'أقسام التسوق');
 });
 await run('welcome-login-choice',{width:360,height:800},async page=>{
  await page.goto(base+'/');await visible(page,titles[0]);await button(page,'تخطي');
  await page.getByTestId('welcome-screen').waitFor();await button(page,'تسجيل الدخول');
  await page.waitForURL('**/login?next=home');await visible(page,'مرحباً بعودتك');
  assert.equal(await completed(page),true);assert.equal(await page.getByRole('tablist').count(),0);
  await button(page,'متابعة التسوق كضيف');await visible(page,'أقسام التسوق');await noOverflow(page);
 });
 await run('first-guest-region-sheet',{width:360,height:800},async(page,state)=>{
  await page.goto(base+'/');await visible(page,titles[0]);await button(page,'تخطي');
  await page.getByTestId('welcome-screen').waitFor();await button(page,'المتابعة كضيف');
  const sheet=page.getByTestId('region-selection-sheet');await sheet.waitFor();
  assert.equal(await page.getByText('أين تريد التسوق؟',{exact:true}).count(),0,'No inline region card');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('overback.catalog.v1')??'null')?.state?.regionId??null),null,'Do not silently choose sole region');
  await noOverflow(page);await page.screenshot({path:join(artifacts,'first-region-sheet.png')});
  await sheet.getByRole('button',{name:'لاحقاً',exact:true}).click();await sheet.waitFor({state:'hidden'});
  await page.getByRole('button',{name:'اختيار منطقة التسعير',exact:true}).click();await sheet.waitFor();
  await sheet.getByRole('radio',{name:'منطقة الاختبار',exact:true}).click();await sheet.waitFor({state:'hidden'});
  await page.waitForFunction(id=>JSON.parse(localStorage.getItem('overback.catalog.v1')??'null')?.state?.regionId===id,fixtureRegion);
  await page.reload();await page.getByTestId('product-grid').first().waitFor();assert.equal(await sheet.count(),0,'Persisted region must not reopen');
  assert.equal(state.shoppingWrites.length,0);await noOverflow(page);
 },'first-guest');
 for(const width of [320,360,390]){
  await run('populated-commerce-'+width,{width,height:800},async page=>{
   await page.goto(base+'/browse');await sameRow(page.getByRole('button',{name:'قسم الاختبار 1',exact:true}),page.getByRole('button',{name:'قسم الاختبار 2',exact:true}),'categories '+width,width>=340?80:100);await noOverflow(page);
   const tiles=page.getByTestId('category-tile-image');assert.equal(await tiles.count(),3);await button(page,'جميع المنتجات');await page.waitForURL(/\/browse\?all=1/);await page.getByTestId('product-grid').waitFor();
   await page.screenshot({path:join(artifacts,'categories-'+width+'.png')});
   await page.goto(base+'/favorites');const grid=page.getByTestId('product-grid');
   await sameRow(grid.getByRole('button',{name:/^منتج الاختبار 1/}).first(),grid.getByRole('button',{name:/^منتج الاختبار 2/}).first(),'favorites '+width);await noOverflow(page);
   await page.screenshot({path:join(artifacts,'favorites-'+width+'.png')});
   await page.goto(base+'/checkout');await visible(page,'عنوان التوصيل');await page.getByRole('radio',{name:/مستلم الاختبار/}).waitFor();assert.equal(await page.getByRole('tablist').count(),0,'checkout has no shop tabs');await noOverflow(page);
   await page.screenshot({path:join(artifacts,'checkout-'+width+'.png')});
   await button(page,'استلام من المتجر');await visible(page,'موقع الاستلام للاختبار');await noOverflow(page);await button(page,'العودة إلى التوصيل');await visible(page,'عنوان التوصيل');
  },true);
 }
 await run('product-unavailable-saved-variant',{width:360,height:800},async(page,state)=>{
  await page.goto(base+'/product?id='+fixtureOffers[0].product_id+'&variant='+fid(99));
  await visible(page,'الخيار الذي فتحته غير متاح هنا. راجع الخيار المعروض وسعره قبل الإضافة.');
  const add=page.getByRole('button',{name:'إضافة إلى السلة',exact:true});
  assert.ok(await add.isDisabled()||await add.getAttribute('aria-disabled')==='true');
  await button(page,'اختيار الخيار المعروض');await add.waitFor();
  await page.waitForFunction(()=>[...document.querySelectorAll('[role=button],button')].some(e=>e.textContent?.trim()==='إضافة إلى السلة'&&e.getAttribute('aria-disabled')!=='true'&&!e.disabled));
  assert.equal(state.shoppingWrites.length,0);await noOverflow(page);
  await button(page,'تغيير المنطقة');await visible(page,'منطقة التسوق');assert.equal(state.shoppingWrites.length,0);
 },true);
 await run('favorites-unavailable-region',{width:360,height:800},async(page,state)=>{
   state.hideOffers=true;
   const before=[...state.shopping.favorites];
   await page.goto(base+'/favorites');
   await visible(page,before.length+' عناصر محفوظة غير متاحة في المنطقة أو العملة الحالية. لم تُحذف من المفضلة.');
   await button(page,'تغيير المنطقة');
   await visible(page,'منطقة التسوق');
   await page.getByRole('radio',{name:'منطقة الاختبار',exact:true}).waitFor();
    assert.deepEqual(state.shopping.favorites,before);
   assert.equal(state.shoppingWrites.length,0);
   await noOverflow(page);
 },true);
 await run('arabic-price-filter',{width:360,height:800},async page=>{
  await page.goto(base+'/browse?category='+fixtureCategories[0].id);
  await page.getByTestId('browse-toolbar').getByRole('button',{name:'تصفية',exact:true}).click();
  const min=page.getByLabel('من',{exact:true}),max=page.getByLabel('إلى',{exact:true});
  await min.fill('١٢٠٠');await max.fill('۹۰۰');
  await visible(page,'يجب ألا يتجاوز سعر البداية سعر النهاية.');
  assert.ok(await page.getByRole('button',{name:'عرض النتائج',exact:true}).isDisabled());
  await min.fill('٥٠٠');await max.fill('۱۵۰۰');
  await button(page,'عرض النتائج');
  await page.waitForURL(url=>url.searchParams.get('min')==='500'&&url.searchParams.get('max')==='1500');
  await noOverflow(page);
 },true);
 await run('category-product-toolbar',{width:360,height:800},async page=>{
  await page.goto(base+'/browse?category='+fixtureCategories[0].id);
  const toolbar=page.getByTestId('browse-toolbar');await toolbar.waitFor();await noOverflow(page);
  assert.equal(await page.getByLabel('البحث',{exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:'اختيار منطقة التسعير',exact:true}).count(),0);
  await toolbar.getByRole('button',{name:'الترتيب',exact:true}).click();
  await page.getByRole('radio',{name:'الأقل سعراً',exact:true}).click();await page.waitForURL(/sort=low/);
  await toolbar.getByRole('button',{name:'تصفية',exact:true}).click();await visible(page,'نطاق السعر (ر.ي)');
  await page.getByRole('radio',{name:'المنتجات المتوفرة فقط',exact:true}).click();await button(page,'عرض النتائج');await page.waitForURL(/stock=1/);
  await toolbar.getByRole('button',{name:'مسح الكل',exact:true}).click();await page.waitForFunction(()=>!new URL(location.href).searchParams.has('stock'));
  await noOverflow(page);const cards=page.getByTestId('product-grid-row').first().getByTestId('store-product-card');await cards.first().waitFor();if(await cards.count()>1){const heights=await cards.evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().height));assert.ok(Math.max(...heights)-Math.min(...heights)<=1,'Aligned product cards');}await page.screenshot({path:join(artifacts,'category-product-toolbar-360.png')});
  const lightColor=await cards.first().evaluate(el=>getComputedStyle(el).backgroundColor);
  await page.goto(base+'/my-shop');await page.getByRole('button',{name:/مظهر التطبيق/}).waitFor();assert.equal(await page.getByRole('button',{name:'اختيار منطقة التسعير',exact:true}).count(),0,'No region action in account header');await page.getByRole('button',{name:/مظهر التطبيق/}).click();await page.getByRole('radio',{name:'داكن',exact:true}).click();
  await page.goto(base+'/browse?category='+fixtureCategories[0].id);await page.getByTestId('browse-toolbar').waitFor();
  const darkCards=page.getByTestId('product-grid-row').first().getByTestId('store-product-card');await darkCards.first().waitFor();
  assert.notEqual(await darkCards.first().evaluate(el=>getComputedStyle(el).backgroundColor),lightColor,'Dark theme changes card surface');
  if(await darkCards.count()>1){const boxes=await darkCards.evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,h:r.height}}));assert.ok(boxes[0].x>boxes[1].x,'RTL first product on the right');assert.ok(Math.abs(boxes[0].h-boxes[1].h)<=1,'Dark cards equal heights');}
  await noOverflow(page);await page.screenshot({path:join(artifacts,'category-product-dark-360.png')});
  await page.goto(base+'/my-shop');await page.getByRole('button',{name:/مظهر التطبيق/}).click();await page.getByRole('radio',{name:'فاتح',exact:true}).click();
 },true);
 await run('catalog-search-and-history',{width:360,height:800},async page=>{
  await page.goto(base+'/');await visible(page,'أقسام التسوق');
  assert.equal(await page.getByTestId('search-home').count(),0);await button(page,'فتح البحث');const search=page.getByTestId('home-search-modal').getByLabel('البحث',{exact:true});await search.fill('منتج الاختبار');
  await visible(page,'اقتراحات البحث');await visible(page,'المنتجات المطابقة');await page.getByRole('button',{name:'فتح منتج الاختبار 1',exact:true}).waitFor();await noOverflow(page);
  await button(page,'عرض جميع النتائج');
  await page.waitForURL(/\/browse\?/);await visible(page,'نتائج البحث');await page.getByTestId('home-search-modal').waitFor({state:'hidden'});
  assert.equal(new URL(page.url()).searchParams.get('q'),'منتج الاختبار');
  assert.equal(await page.getByRole('button',{name:'فتح البحث',exact:true}).count(),1,'Only the active tab exposes its search control');
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('overback.catalog.v1')??'null')?.state?.searchHistory?.[0]==='منتج الاختبار');
  await button(page,'فتح البحث');await page.getByTestId('home-search-modal').getByLabel('البحث',{exact:true}).fill('');
  await page.getByTestId('search-history').getByText('عمليات البحث الأخيرة',{exact:true}).waitFor({state:'visible'});await visible(page,'تصفح حسب القسم');await noOverflow(page);
  await page.screenshot({path:join(artifacts,'search-history-360.png')});
  await page.getByTestId('search-history').getByRole('button',{name:'مسح الكل',exact:true}).click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('overback.catalog.v1')??'null')?.state?.searchHistory?.length===0);
  await button(page,'إغلاق البحث');await page.goto(base+'/browse?category='+fixtureCategories[0].id);await button(page,'فتح البحث');await visible(page,'هذا القسم');await visible(page,'كل المتجر');await page.getByLabel('البحث',{exact:true}).fill('منتج الاختبار');await button(page,'عرض جميع النتائج');await page.waitForURL(/q=/);assert.equal(new URL(page.url()).searchParams.get('category'),fixtureCategories[0].id);
 },true);
 await run('home-redesign-populated',{width:360,height:800},async(page)=>{
  await page.goto(base+'/');await visible(page,'أقسام التسوق');
  const categories=page.getByTestId('home-category-grid');await categories.waitFor();const first=await categories.getByRole('button',{name:'قسم الاختبار 1',exact:true}).boundingBox(),second=await categories.getByRole('button',{name:'قسم الاختبار 2',exact:true}).boundingBox();
  assert.ok(first&&second&&Math.abs(first.y-second.y)<3,'Home categories must share a row');
  const circles=categories.getByTestId('home-category-image');assert.ok(await circles.count()>0);const circle=circles.first();const size=await circle.boundingBox();assert.ok(size&&Math.abs(size.width-60)<=1&&Math.abs(size.height-60)<=1,'Small circular category image');assert.ok(await circle.evaluate(el=>parseFloat(getComputedStyle(el).borderTopLeftRadius)>=29),'Category image is circular');
  assert.equal(await page.getByTestId('home-header').getByLabel('البحث',{exact:true}).count(),0);await page.getByRole('button',{name:'اختيار العملة',exact:true}).waitFor();
  await page.getByTestId('product-grid').getByRole('button',{name:'منتج الاختبار 1',exact:true}).first().waitFor();await noOverflow(page);
  const add=page.getByTestId('product-grid-row').getByRole('button',{name:'عرض خيارات منتج الاختبار 1',exact:true});assert.equal((await add.innerText()).trim(),'أضف');assert.ok(await add.evaluate(el=>!['transparent','rgba(0, 0, 0, 0)'].includes(getComputedStyle(el).backgroundColor)),'Compact add button must be filled');assert.equal(await page.getByText('عرض جميع المنتجات',{exact:true}).count(),0);
  await page.screenshot({path:join(artifacts,'home-redesign-360.png')});
  await page.getByRole('button',{name:'عرض الكل',exact:true}).first().click();await page.waitForURL('**/browse');await visible(page,'الأقسام');
 },true);
 await run('home-infinite-feed',{width:360,height:800},async(page,state)=>{
  state.pageFeed=Array.from({length:145},(_,i)=>({...fixtureOffers[0],variant_id:fid(1000+i),product_id:fid(2000+i),product_name:'منتج صفحة '+(i+1)}));state.feedOffsets=[];
  await page.goto(base+'/');const grid=page.getByTestId('product-grid');await grid.waitFor();
  // Wait for fixture data and the actual virtualized scroll host, not a loading grid.
  await grid.getByTestId('product-grid-row').getByRole('button',{name:'منتج صفحة 1',exact:true}).first().waitFor();
  const last=grid.getByTestId('product-grid-row').getByRole('button',{name:'منتج صفحة 145',exact:true}).first();
  const deadline=Date.now()+60000;let progress=null,complete=false;
  while(Date.now()<deadline){
   // Advance less than one viewport, so virtual rows can mount before another scroll.
   // The outer list is the scroll target; never scroll a nested horizontal product rail.
   progress=await grid.evaluate(el=>{
    const host=[el,...el.querySelectorAll('*')].find(node=>node instanceof HTMLElement&&node.clientHeight>100&&node.scrollHeight>node.clientHeight&&/auto|scroll/.test(getComputedStyle(node).overflowY));
    if(!host)return null;
    const max=host.scrollHeight-host.clientHeight;
    host.scrollTop=Math.min(max,host.scrollTop+Math.max(150,Math.floor(host.clientHeight*.65)));
    return {top:Math.round(host.scrollTop),max:Math.round(max),viewport:host.clientHeight};
   });
   // Check completion only after the terminal page arrives and the last row is visible.
   if(state.feedOffsets.includes(144)&&await last.isVisible()&&await page.getByText('وصلت إلى آخر المنتجات',{exact:true}).isVisible()){complete=true;break;}
   await page.waitForTimeout(180);
  }
  assert.ok(complete,'Infinite feed did not reach the final product and footer; offsets='+JSON.stringify(state.feedOffsets)+' scroll='+JSON.stringify(progress));
  assert.ok(await grid.getByTestId('product-grid-row').count()<73,'Long feed should not mount all 73 rows');
  assert.equal(await grid.getByTestId('product-grid-row').getByRole('button',{name:'منتج صفحة 145',exact:true}).count(),2,'one image and one name control for last product');
  assert.ok(state.feedOffsets.includes(144),'Seventh page fetched automatically');assert.equal(await page.getByText('عرض المزيد',{exact:true}).count(),0);assert.equal(await page.getByText('عرض جميع المنتجات',{exact:true}).count(),0);await noOverflow(page);
 },true);
 await run('home-quick-shop-and-discovery',{width:360,height:800},async(page,state)=>{
  await page.goto(base+'/');await visible(page,'وصل حديثاً');
  const grid=page.getByTestId('product-grid');await grid.waitFor();
  await page.getByRole('button',{name:'الإشعارات، 1 غير مقروءة',exact:true}).waitFor();
  const add=grid.getByTestId('product-grid-row').getByRole('button',{name:'عرض خيارات منتج الاختبار 1',exact:true});
  await add.click();await page.waitForFunction(()=>document.body.textContent?.includes('أضيف المنتج إلى السلة'));
  assert.equal(state.shopping.cart[0].quantity,2);assert.equal(state.shoppingWrites.length,1);
  state.extraVariant=true;
  await add.click();await visible(page,'اختر الخيار المناسب');
  assert.equal(state.shoppingWrites.length,1);
  await page.getByRole('radio',{name:/خيار إضافي/}).click();
  await button(page,'إضافة إلى السلة');await page.getByText('اختر الخيار المناسب',{exact:true}).waitFor({state:'hidden'});
  assert.ok(state.shopping.cart.some(l=>l.variantId===fid(299)&&l.quantity===1));
  assert.equal(state.shoppingWrites.length,2);await noOverflow(page);
  await grid.getByTestId('product-grid-row').getByRole('button',{name:'منتج الاختبار 1',exact:true}).first().click();
  await page.waitForURL(/\/product\?/);await visible(page,'تفاصيل المنتج');
  await button(page,'إغلاق تفاصيل المنتج');await page.waitForURL('**/');
  await visible(page,'شاهدتها مؤخراً');await noOverflow(page);
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('overback.recently-viewed.v1')??'null')?.state?.items?.length===1);
  await page.reload();await visible(page,'شاهدتها مؤخراً');await noOverflow(page);assert.deepEqual(state.violations,[]);
 },true);
 await run('product-detail-compact-gallery-and-delivery',{width:360,height:800},async(page,state)=>{
  state.productGallery=true;await page.goto(base+'/product?id='+fixtureOffers[0].product_id+'&variant='+fixtureOffers[0].variant_id);
  const gallery=page.getByTestId('product-gallery'),info=page.getByTestId('product-information'),footer=page.getByTestId('product-purchase-footer');
  await gallery.waitFor();await info.waitFor();await footer.waitFor();
  const g=await gallery.boundingBox(),i=await info.boundingBox(),f=await footer.boundingBox();
  assert.ok(g&&i&&f&&i.y>=g.y+g.height-2&&i.y-g.y-g.height<28,'Gallery and information must not overlap or leave excessive blank space');
  assert.ok(f.y+f.height<=page.viewportSize().height+1,'Purchase bar remains visible');
  await page.getByRole('button',{name:'صورة 2',exact:true}).click();await page.getByRole('button',{name:'عرض الصورة 2 بحجم أكبر',exact:true}).click();
  await button(page,'تكبير الصورة');await visible(page,'150%');await button(page,'إغلاق الصورة');
  await button(page,'عرض الرسوم');await visible(page,'مناطق ورسوم التوصيل');await button(page,'إغلاق النافذة');
  await button(page,'المواصفات');assert.equal(await page.getByText('المادة',{exact:true}).count(),0);
  await button(page,'المواصفات');await visible(page,'المادة');await button(page,'المواصفات');
  await noOverflow(page);await page.screenshot({path:join(artifacts,'product-detail-compact.png')});
  await footer.getByRole('button',{name:'إضافة إلى السلة',exact:true}).click();
  await visible(page,'أضيفت الكمية إلى السلة');const toast=await page.getByRole('alert').filter({hasText:'أضيفت الكمية إلى السلة'}).boundingBox();assert.ok(toast&&toast.y+toast.height<f.y,'Toast must not obstruct purchase bar');
  assert.equal(state.shopping.cart[0].quantity,2);assert.deepEqual(state.violations,[]);
 },true);
 await run('campaign-navigation',{width:360,height:800},async page=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(base+'/');const carousel=page.getByTestId('campaign-carousel');await carousel.waitFor();
  const first=carousel.getByTestId('campaign-page-1'),second=carousel.getByTestId('campaign-page-2');
  const assertSlide=async n=>{
   await carousel.getByRole('button',{name:'الشريحة '+n+'، الحالية',exact:true}).waitFor();
   await carousel.getByRole('button',{name:'الشريحة '+(n===1?2:1),exact:true}).waitFor();
   // Verify the actual viewport moved to the target rather than relying on aria-selected
   // (React Native Web does not consistently expose selected on buttons).
   await page.waitForFunction(n=>{const el=document.querySelector('[data-testid="campaign-scroll"]');return el&&el.clientWidth>0&&Math.abs(el.scrollLeft-(n-1)*el.clientWidth)<=3},n);
  };
  await assertSlide(1);
  await second.click();await assertSlide(2);
  await first.click();await assertSlide(1);
  await second.click();await assertSlide(2);await noOverflow(page);
  await page.screenshot({path:join(artifacts,'campaign-second-360.png')});
  await carousel.getByRole('button',{name:'استكشف القسم 2',exact:true}).click();
  await page.waitForURL(/\/browse\?/);assert.equal(new URL(page.url()).searchParams.get('category'),fixtureCategories[1].id);
 },true);
 await run('cart-redesign-undo-and-quantity',{width:320,height:640},async (page,state)=>{
  await page.goto(base+'/cart');const footer=page.getByTestId('cart-checkout-footer');await footer.waitFor();await visible(page,'منتج الاختبار 1');
  await page.getByRole('button',{name:'زيادة الكمية',exact:true}).click();
  await visible(page,'قطعتان في السلة');assert.equal(state.shopping.cart[0]?.quantity,2);
  await button(page,'إجراءات المنتج');await page.getByRole('button',{name:'إزالة المنتج',exact:true}).click();await visible(page,'سلتك فارغة');
  await button(page,'تراجع');await visible(page,'منتج الاختبار 1');
  await visible(page,'قطعتان في السلة');assert.equal(state.shopping.cart[0]?.quantity,2);
  await noOverflow(page);const bounds=await footer.boundingBox();assert.ok(bounds&&bounds.y+bounds.height<=640+1,'Checkout action remains inside viewport');
  await page.screenshot({path:join(artifacts,'cart-redesign-320.png')});
  assert.equal(state.shoppingWrites.length,3);await page.reload();await visible(page,'قطعتان في السلة');assert.equal(state.shopping.cart[0]?.quantity,2);
 },true);
 await run('favorites-exact-option-and-bulk-actions',{width:360,height:800},async(page,state)=>{
  await page.goto(base+'/favorites');const card=page.getByTestId('store-product-card').filter({hasText:'منتج الاختبار 2'}).first();await card.waitFor();
  await card.getByRole('button',{name:'إضافة منتج الاختبار 2 إلى السلة',exact:true}).click();
  await page.waitForFunction(()=>document.body.textContent?.includes('أضيف 1 إلى السلة'));assert.ok(state.shopping.cart.some(l=>l.variantId===fixtureOffers[1].variant_id&&l.quantity===1));assert.equal(state.shopping.favorites.length,fixtureOffers.length);
  await button(page,'تحديد');await page.getByRole('checkbox',{name:'تحديد منتج الاختبار 1',exact:true}).click();await page.getByRole('checkbox',{name:'تحديد منتج الاختبار 2',exact:true}).click();
  await button(page,'حذف المحدد');await button(page,'إزالة');await page.waitForFunction(()=>document.body.textContent?.includes('تمت إزالة العناصر المحددة'));assert.equal(state.shopping.favorites.length,fixtureOffers.length-2);
  await button(page,'تراجع');await page.waitForFunction(()=>document.body.textContent?.includes('4 عناصر محفوظة'));assert.equal(state.shopping.favorites.length,fixtureOffers.length);await noOverflow(page);
 },true);
 await run('cart-edit-variant-and-save-for-later',{width:360,height:800},async(page,state)=>{
  state.extraVariant=true;await page.goto(base+'/cart');await visible(page,'منتج الاختبار 1');
  await button(page,'تعديل الخيار');await page.getByRole('radio',{name:/خيار إضافي/}).click();await button(page,'حفظ التعديل');
  await page.waitForFunction(()=>document.body.textContent?.includes('تم تعديل الخيار'));assert.deepEqual(state.shopping.cart,[{variantId:fid(299),quantity:1}]);
  await button(page,'إجراءات المنتج');await page.getByRole('button',{name:'نقل إلى المفضلة',exact:true}).click();await visible(page,'سلتك فارغة');assert.ok(state.shopping.favorites.includes(fid(299)));assert.deepEqual(state.shopping.cart,[]);
  await button(page,'تراجع');await visible(page,'منتج الاختبار 1');assert.deepEqual(state.shopping.cart,[{variantId:fid(299),quantity:1}]);assert.ok(!state.shopping.favorites.includes(fid(299)),'Undo removes only favorite introduced by move');await noOverflow(page);
 },true);
 await run('favorites-progressive-and-cached-preview',{width:360,height:700},async(page,state)=>{
  state.favoriteFeed=Array.from({length:26},(_,i)=>({...fixtureOffers[0],variant_id:fid(600+i),product_id:fid(700+i),product_name:'محفوظ '+(i+1)}));state.favoriteReads=[];state.shopping.favorites=state.favoriteFeed.map(o=>o.variant_id);
  await page.goto(base+'/favorites');await visible(page,'محفوظ 1');assert.equal(state.favoriteReads[0],12);assert.ok(state.favoriteReads.every(n=>n<=12));
  await button(page,'إجراءات');await page.getByRole('radio',{name:'الأقل سعراً',exact:true}).click();
  await page.waitForFunction(()=>!document.body.textContent?.includes('جارٍ تحميل بقية العناصر لتطبيق الترتيب والتصفية على المفضلة كاملة.'));
  assert.ok(state.favoriteReads.length>=3);assert.ok(state.favoriteReads.includes(2));assert.ok(state.favoriteReads.every(n=>n<=12));
  await page.waitForFunction(()=>Object.keys(localStorage).some(k=>k.startsWith('overback.saved-preview.v1.')&&(localStorage.getItem(k)??'').includes('محفوظ 1')));
  state.hideOffers=true;state.hidePreview=true;await page.reload();await visible(page,'محفوظ 1');assert.ok(state.shopping.favorites.length===26);await noOverflow(page);
 },true);
 await run('cart-price-change-and-existing-favorite-undo',{width:360,height:800},async(page,state)=>{
  await page.goto(base+'/cart');await visible(page,'منتج الاختبار 1');
  state.changedPrice=true;await button(page,'إجراءات');await button(page,'تحديث الأسعار والتوفر');await visible(page,'تغير سعر بعض المنتجات. راجع المجموع الجديد قبل المتابعة.');
  assert.ok(await page.getByRole('button',{name:'إتمام الطلب',exact:true}).isDisabled());await button(page,'اعتماد الأسعار المحدثة');
  const before=[...state.shopping.favorites];await button(page,'إجراءات المنتج');await page.getByRole('button',{name:'نقل إلى المفضلة',exact:true}).click();await visible(page,'سلتك فارغة');await button(page,'تراجع');await visible(page,'منتج الاختبار 1');assert.deepEqual(state.shopping.favorites,before);assert.deepEqual(state.shopping.cart,[{variantId:fixtureOffers[0].variant_id,quantity:1}]);await noOverflow(page);
 },true);
 await run('customer-transfer-refund',{width:320,height:800},async(page,state)=>{
  state.seedDelivered();Object.assign(state.order,{status:'cancelled',payment_method:'manual_transfer'});
  state.status='verified';state.reference='QA-123';state.proof=true;state.refund='unavailable';
  await page.goto(base+'/my-shop?section=orders&target='+state.orderId);
  await visible(page,'تعذر التحقق من حالة الاسترداد. حاول مجددًا.');
  state.refund='pending';await button(page,'تحديث حالة الاسترداد');await page.getByText(/بانتظار ردّ المبلغ/).waitFor();
  await visible(page,'هذا الطلب مغلق. لا ترسل أي مبلغ إضافي.');await noOverflow(page);
  await page.getByText('استرداد الحوالة',{exact:true}).scrollIntoViewIfNeeded();
  await page.screenshot({path:join(artifacts,'customer-refund-pending-320.png')});
  state.refund='refunded';await button(page,'تحديث حالة الاسترداد');await page.getByText(/سجّل المتجر ردّ المبلغ/).waitFor();
  assert.equal(await page.getByRole('button',{name:'تحديث حالة الاسترداد'}).count(),0);
  assert.ok(state.refundReads>=3);assert.deepEqual(state.violations,[]);
  await page.goto(base+'/checkout-result?order='+state.orderId);await visible(page,'الطلب مغلق');
  await page.getByText(/سجّل المتجر ردّ المبلغ/).waitFor();await visible(page,'هذا الطلب مغلق. لا ترسل أي مبلغ إضافي.');
  await noOverflow(page);await page.screenshot({path:join(artifacts,'customer-refund-saved-320.png')});
 },true);
 await run('closed-order-no-payment-prompt',{width:360,height:800},async(page,state)=>{
  state.seedDelivered();state.order.status='returned_to_warehouse';
  await page.goto(base+'/checkout-result?order='+state.orderId);await visible(page,'الطلب مغلق');
  assert.equal(await page.getByText(/ستدفع قيمة طلبك/).count(),0);
  state.order.payment_method='manual_transfer';state.order.status='cancelled';await page.reload();
  await visible(page,'هذا الطلب مغلق. لا ترسل أي مبلغ إضافي.');await visible(page,'لا توجد حالة استرداد مؤكدة لهذا الطلب.');
  assert.equal(await page.getByText(/المبلغ المطلوب تحويله|إرفاق إيصال التحويل|إتمام الدفع/).count(),0);
  assert.deepEqual(state.calls,[]);assert.deepEqual(state.violations,[]);
 },true);
 await run('compact-order-history-actions',{width:320,height:800},async(page,state)=>{
  state.seedDelivered();
  await page.goto(base+'/my-shop?section=orders');
  const card=page.getByTestId('customer-order-card');await card.waitFor();
  const before=state.shoppingWrites.length;
  await card.getByRole('button',{name:'إعادة الشراء',exact:true}).click();
  await page.getByRole('button',{name:'إضافة المتاح إلى السلة',exact:true}).waitFor();
  assert.equal(state.shoppingWrites.length,before,'Repeat action must not write before confirmation');
  await button(page,'إلغاء');await card.waitFor();
  assert.equal(state.shoppingWrites.length,before,'Dismissed repeat must not change shopping');
  await button(page,'ترتيب');await button(page,'الأقدم أولاً');
  await page.getByText('الأقدم أولاً',{exact:true}).waitFor();
  await card.getByRole('button',{name:'عرض تفاصيل طلب '+state.orderId.slice(0,8),exact:true}).click();
  await page.getByRole('heading',{name:'تفاصيل الطلب',exact:true}).waitFor();
  await button(page,'إجراءات الطلب');await page.getByRole('button',{name:'تحديث حالة الطلب',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'إلغاء الطلب',exact:true}).count(),0,'Delivered order is not cancellable');
  await button(page,'إغلاق النافذة');await button(page,'العودة إلى الطلبات');
  await page.getByText('الأقدم أولاً',{exact:true}).waitFor();await card.waitFor();
  await noOverflow(page);assert.equal(state.shoppingWrites.length,before);assert.deepEqual(state.violations,[]);
 },true);
 for(const scenario of ['lost','offline','rejected']){
  await run('partial-return-'+scenario,{width:320,height:800},async(page,state)=>{
   state.seedDelivered();state.partialScenario=scenario;state.partialWrites=[];
   state.order.customer_order_lines[0].quantity=3;
   state.order.quote={...state.order.quote,products_yer:'3000',products_display:'3000',total_display:'3500',total_yer:'3500',lines:state.order.quote.lines.map(line=>({...line,quantity:3}))};
   await page.goto(base+'/my-shop?section=orders&target='+state.orderId);await button(page,'طلب إرجاع جزئي');
   await visible(page,'اختر قطعة واحدة على الأقل.');
   const submit=page.getByRole('button',{name:'تأكيد الإرجاع الجزئي',exact:true});
   await page.getByLabel('سبب الإرجاع',{exact:true}).fill('قطعتان تالفتان');assert.ok(await submit.isDisabled());
   for(let n=0;n<3;n++)await button(page,'زيادة الكمية');
   assert.ok(await submit.isDisabled());await page.getByText(/لإرجاع كل المنتجات/).waitFor();
   await button(page,'تقليل الكمية');
   const amount=page.getByText(/المبلغ المتوقع .*دون رسوم التوصيل/);await amount.waitFor();assert.match(await amount.innerText(),/2,000/);
   await amount.evaluate(el=>el.scrollIntoView({block:'center'}));await noOverflow(page);
   if(scenario==='lost')await page.screenshot({path:join(artifacts,'return-pick-320.png')});
   await submit.click();
   if(scenario==='offline'){
    await buttonReady(page,'إعادة إرسال الطلب نفسه');
    assert.equal(await page.getByLabel('سبب الإرجاع',{exact:true}).isEditable(),false);
    await button(page,'إعادة إرسال الطلب نفسه');
   }else if(scenario==='rejected'){
    await page.getByText(/تعذر قبول الإرجاع/).waitFor();
    await page.getByLabel('سبب الإرجاع',{exact:true}).and(page.locator(':read-write')).waitFor();
    assert.equal(await page.getByLabel('سبب الإرجاع',{exact:true}).isEditable(),true);await submit.click();
   }
   await page.getByText(/المرتجع: بانتظار المراجعة/).waitFor();
   assert.equal(state.partialWrites.length,scenario==='lost'?1:2);assert.deepEqual(state.partialWrites[0],state.partialWrites.at(-1));
   state.partialStatus='refunded';await page.reload();await page.getByText(/المرتجع: تم استرداد المبلغ/).waitFor();
   assert.equal(await page.getByRole('button',{name:'طلب إرجاع جزئي'}).count(),0);await noOverflow(page);assert.deepEqual(state.violations,[]);
  },true);
 }
 await run('account-exchange-attribution',{width:320,height:800},async(page,state)=>{
  state.seedDelivered();
  await page.goto(base+'/my-shop?section=orders');
  await page.getByRole('button',{name:'عرض تفاصيل طلب '+state.orderId.slice(0,8),exact:true}).click();
  await button(page,'طلب استبدال كامل');
  assert.equal(await page.getByRole('button',{name:'طلب إرجاع جزئي'}).count(),0);
  await button(page,'إلغاء طلب الاستبدال قبل التسجيل');
  await buttonReady(page,'طلب إرجاع جزئي');
  await button(page,'طلب استبدال كامل');
  await page.getByLabel('سبب الاستبدال',{exact:true}).fill('QA سبب الاستبدال');
  await page.getByLabel('المنتج البديل المطلوب',{exact:true}).fill('QA المنتج البديل');
  await button(page,'متابعة طلب الاستبدال');assert.equal(state.exchangeWrites.length,0);
  await button(page,'تأكيد طلب الاستبدال');await visible(page,'الاستبدال: بانتظار المراجعة');
  assert.equal(state.exchangeWrites.length,1);await noOverflow(page);
  await page.reload();await visible(page,'الاستبدال: بانتظار المراجعة');assert.equal(state.exchangeWrites.length,1);
  assert.deepEqual(state.violations,[]);await page.screenshot({path:join(artifacts,'account-exchange-320.png')});
 },true);
 await run('managed-home-sections',{width:360,height:800},async(page,state)=>{
  state.sections=[{id:fid(101),slot:1,title:'مختارات الاختبار',category_id:fixtureCategories[0].id,region_id:fixtureRegion,in_stock_only:true,active:true,starts_at:null,ends_at:null,revision:fid(102)}];
  await page.goto(base+'/');await visible(page,'مختارات الاختبار');assert.ok(state.sectionReads>0);
  await noOverflow(page);await page.screenshot({path:join(artifacts,'managed-home-sections-360.png')});
  state.sections=[];await page.reload();await visible(page,'تصفح المنتجات');
  await page.getByText('مختارات الاختبار',{exact:true}).waitFor({state:'hidden'});
  assert.deepEqual(state.violations,[]);
 },true);
 await run('store-information-published',{width:320,height:800},async(page,state)=>{
  await page.goto(base+'/my-shop?section=information');await button(page,'خصوصية الاختبار');await visible(page,'النص المنشور للاختبار');
  await page.goto(base+'/my-shop?section=information&policy=privacy');await visible(page,'النص المنشور للاختبار');
  state.information=[];await button(page,'تحديث معلومات المتجر');await visible(page,'هذه الصفحة غير منشورة حالياً.');
  assert.equal(await page.getByText('النص المنشور للاختبار',{exact:true}).count(),0);await button(page,'كل صفحات المتجر');await visible(page,'معلومات المتجر غير متاحة حالياً');assert.equal(new URL(page.url()).searchParams.has('policy'),false);
  assert.equal(await page.getByText('النص المنشور للاختبار',{exact:true}).count(),0);await noOverflow(page);
 },true);
 for(const width of [320,360,390])await run('compact-auth-'+width,{width,height:740},async page=>{
  await page.addInitScript(()=>localStorage.setItem('overback.onboarding.v1',JSON.stringify({state:{completed:true},version:0})));
  // Expo Router may retain earlier screens in the DOM. Scope all interactions to
  // the visible form identified by its heading, not the entire navigation stack.
  const activeForm=async(title)=>{
   const form=page.locator('[data-testid="auth-form-layout"]:visible').filter({has:page.getByRole('heading',{name:title,exact:true})});
   await form.waitFor({state:'visible'});assert.equal(await form.count(),1);
   assert.equal(await form.getByTestId('auth-brand').count(),1);return form;
  };
  const input=(form,label)=>form.locator('input:visible').and(form.getByLabel(label,{exact:true}));
  const action=(form,label)=>form.getByRole('button',{name:label,exact:true});
  await page.goto(base+'/login?next=home');
  let login=await activeForm('مرحباً بعودتك');assert.equal(new URL(page.url()).pathname,'/login');
  const email=input(login,'البريد الإلكتروني');await email.fill('invalid');await login.getByText('أدخل بريداً إلكترونياً صالحاً',{exact:true}).waitFor();
  await email.fill('test@example.invalid');const pass=input(login,'كلمة المرور');await pass.fill('ExamplePassword123');
  // Verify the effective DOM property, rather than the optional HTML attribute.
  const checkType=async(type)=>{await pass.and(page.locator(type==='password'?'input[type="password"]':'input:not([type="password"])')).waitFor();assert.equal(await pass.evaluate(el=>el.type),type);assert.equal(await pass.inputValue(),'ExamplePassword123');};
  await checkType('password');
  await action(login,'إظهار كلمة المرور').click();await action(login,'إخفاء كلمة المرور').waitFor();await checkType('text');
  await action(login,'إخفاء كلمة المرور').click();await action(login,'إظهار كلمة المرور').waitFor();await checkType('password');
  await noOverflow(page);await page.screenshot({path:join(artifacts,'compact-login-'+width+'.png')});
  await action(login,'إنشاء حساب').click();await page.waitForURL('**/account-access*');
  const signup=await activeForm('إنشاء حساب');
  await input(signup,'الاسم الكامل').fill('اسم الاختبار');
  await input(signup,'البريد الإلكتروني').fill('test@example.invalid');
  await input(signup,'كلمة المرور').fill('ExamplePassword123');
  await input(signup,'تأكيد كلمة المرور').fill('Mismatch123456');await signup.getByText('كلمتا المرور غير متطابقتين.',{exact:true}).waitFor();
  const signupButton=action(signup,'إنشاء حساب');assert.equal(await signupButton.isEnabled(),false);
  await input(signup,'تأكيد كلمة المرور').fill('ExamplePassword123');
  await signupButton.click({trial:true,timeout:15000});assert.equal(await signupButton.isEnabled(),true);await noOverflow(page);
  await page.screenshot({path:join(artifacts,'compact-signup-'+width+'.png'),fullPage:true});
  assert.equal(await action(signup,'لدي رمز تأكيد').count(),0);
  await page.goto(base+'/account-access?mode=confirm&next=home');
  const confirmation=await activeForm('تأكيد البريد الإلكتروني');
  await input(confirmation,'رمز التحقق').waitFor();await noOverflow(page);
  await action(confirmation,'العودة إلى تسجيل الدخول').click();await page.waitForURL('**/login*');
  login=await activeForm('مرحباً بعودتك');
  await action(login,'نسيت كلمة المرور؟').click();await page.waitForURL('**/account-access?*');
  const recovery=await activeForm('استرداد كلمة المرور');
  await action(recovery,'لدي رمز استرداد').click();
  const reset=await activeForm('تعيين كلمة مرور جديدة');
  await input(reset,'رمز التحقق').waitFor();await noOverflow(page);
 });
 await run('phone-auth-ui',{width:360,height:800},async page=>{
  await page.addInitScript(()=>localStorage.setItem('overback.onboarding.v1',JSON.stringify({state:{completed:true},version:0})));
  await page.goto(base+'/account-access');await button(page,'رقم الهاتف');
  await page.getByLabel('رقم الهاتف الدولي (+967…)',{exact:true}).waitFor();
  await page.getByLabel('كلمة المرور',{exact:true}).waitFor();await noOverflow(page);
  await page.goto(base+'/account-access?mode=recover&channel=phone');await visible(page,'إرسال رمز الاسترداد');
  await page.getByLabel('رقم الهاتف الدولي (+967…)',{exact:true}).waitFor();
  await button(page,'البريد الإلكتروني');await page.getByLabel('البريد الإلكتروني',{exact:true}).waitFor();assert.equal(await page.getByLabel('رقم الهاتف الدولي (+967…)',{exact:true}).count(),0);await noOverflow(page);
 });
 await run('public-deletion-guest',{width:320,height:800},async page=>{
  await page.goto(base+'/delete-account');await visible(page,'طلب حذف حساب أوفر باك');
  await button(page,'تسجيل الدخول لمتابعة طلب الحذف');await page.waitForURL(/\/login\?next=delete-account/);
  await visible(page,'مرحباً بعودتك');
  await button(page,'متابعة التسوق كضيف');await page.waitForURL('**/delete-account');
  await visible(page,'سجّل الدخول إلى حسابك الحالي للتحقق من هويتك قبل إرسال الطلب.');await noOverflow(page);
 });
 await run('public-deletion-authenticated',{width:360,height:800},async(page,state)=>{
  await page.goto(base+'/delete-account');await visible(page,'حذف الحساب والبيانات');
  await button(page,'طلب حذف الحساب');await button(page,'تأكيد إرسال الطلب');
  await page.getByText(/تم تسجيل طلب حذف حسابك.*لم يُحذف الحساب بعد/).waitFor();assert.equal(state.deletionWrites.length,1);
  await page.reload();await page.getByText(/تم تسجيل طلب حذف حسابك.*لم يُحذف الحساب بعد/).waitFor();assert.equal(state.deletionWrites.length,1);
  await button(page,'إلغاء طلب الحذف');await page.getByText(/تم إلغاء طلب الحذف السابق/).waitFor();assert.equal(state.deletionWrites.length,2);
  await noOverflow(page);assert.deepEqual(state.violations,[]);
 },true);
 await run('account-hub-separated-profile',{width:360,height:800},async(page,state)=>{
  await page.goto(base+'/my-shop');await visible(page,'عرض وتعديل الملف الشخصي');await visible(page,'طلباتي');
  await page.getByRole('button',{name:'عرض الملف الشخصي',exact:true}).click();
  await visible(page,'المعلومات الشخصية');await button(page,'تعديل الاسم');await visible(page,'الاسم الظاهر');
  assert.equal(await page.getByText('جلسات الحساب المسجلة',{exact:true}).count(),0);
  await noOverflow(page);
 },true);
 await run('account-session-inventory',{width:360,height:800},async(page,state)=>{await page.goto(base+'/my-shop?section=sessions');await visible(page,'الأجهزة والجلسات');await visible(page,'Android');await visible(page,'Windows');await button(page,'تحديث الجلسات');await visible(page,'Windows');await noOverflow(page);assert.deepEqual(state.violations,[]);},true);
 await run('account-privacy-request',{width:320,height:800},async(page,state)=>{
  await page.goto(base+'/my-shop?section=privacy');await visible(page,'حذف الحساب والبيانات');
  await button(page,'طلب حذف الحساب');assert.equal(state.deletionWrites.length,0);
  await button(page,'تراجع');assert.equal(state.deletionWrites.length,0);
  await button(page,'طلب حذف الحساب');await button(page,'تأكيد إرسال الطلب');
  await page.getByText(/تم تسجيل طلب حذف حسابك.*لم يُحذف الحساب بعد/).waitFor();assert.equal(state.deletionWrites.length,1);
  await page.reload();await page.getByText(/تم تسجيل طلب حذف حسابك.*لم يُحذف الحساب بعد/).waitFor();
  await button(page,'إلغاء طلب الحذف');await page.getByText(/تم إلغاء طلب الحذف السابق/).waitFor();
  assert.equal(state.deletionWrites.length,2);assert.equal(state.deletionWrites[1].p_request,fid(98));
  await noOverflow(page);assert.deepEqual(state.violations,[]);
 },true);
 await run('account-referral-attribution',{width:320,height:800},async(page,state)=>{
  await page.goto(base+'/my-shop?section=referrals');await visible(page,'دعوة الأصدقاء');
  await button(page,'إنشاء رمز دعوة');
  await visible(page,'A'.repeat(32));await noOverflow(page);const referralCode=page.getByText('A'.repeat(32),{exact:true});assert.ok(await referralCode.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Referral code fits its container');
  const field=page.getByLabel('رمز دعوة صديق',{exact:true});await field.fill('B'.repeat(32));
  await button(page,'تسجيل رمز الدعوة');assert.equal(state.referralWrites.length,1);
  await button(page,'تراجع');await button(page,'تسجيل رمز الدعوة');await button(page,'تأكيد تسجيل الدعوة');
  await visible(page,'تم تسجيل رمز الدعوة لحسابك.');
  assert.equal(state.referralWrites.length,2);assert.equal(state.referralWrites[1].p_code,'B'.repeat(32));
  await noOverflow(page);await page.reload();await visible(page,'تم تسجيل رمز الدعوة لحسابك.');
  assert.equal(state.referralWrites.length,2);assert.deepEqual(state.violations,[]);
  await page.screenshot({path:join(artifacts,'account-referral-320.png')});
 },true);
 await run('account-cart-conflict',{width:360,height:800},async(page,state)=>{
  await page.goto(base+'/cart');await visible(page,'منتج الاختبار 1');
  state.forceConflict=true;await page.getByRole('button',{name:'زيادة الكمية',exact:true}).click();
  await visible(page,'تغيرت بيانات الحساب على جهاز آخر. اختر الاحتفاظ بنسخة الخادم ثم أعد التعديلات التي تريدها.');
  assert.equal(state.shopping.cart[0].quantity,4);
  assert.equal(await page.getByRole('button',{name:'دمج التعديلات'}).count(),0);
  assert.equal(await page.getByRole('button',{name:'إتمام الطلب',exact:true}).isEnabled(),false);
  await button(page,'الاحتفاظ بنسخة الخادم');await button(page,'تأكيد');
  await page.getByRole('button',{name:'إتمام الطلب',exact:true}).waitFor({state:'visible'});
  await visible(page,'4 قطع في السلة');assert.equal(state.shoppingWrites.length,1);
  assert.deepEqual(state.violations,[]);
 },true);
 await run('account-shopping-reviewed-merge',{width:320,height:700},async(page,state)=>{
  await page.goto(base+'/cart');await visible(page,'منتج الاختبار 1');
  const others=state.shopping.favorites.slice(1);
  state.shopping={...state.shopping,revision:fid(91),favorites:others};
  await button(page,'زيادة الكمية');
  await page.getByRole('button',{name:'دمج التعديلات',exact:true}).waitFor();
  assert.equal(state.shoppingWrites.length,1);
  assert.equal(await page.getByRole('button',{name:'إتمام الطلب',exact:true}).isEnabled(),false);
  assert.equal(await page.getByText(/لم يتم تأكيد تعديل السلة/).count(),0,'No duplicate warning over checkout');
  const footer=await page.getByTestId('cart-checkout-footer').boundingBox();
  assert.ok(footer&&footer.y+footer.height<=701);
  await noOverflow(page);await page.screenshot({path:join(artifacts,'shopping-conflict-320.png')});
  await button(page,'دمج التعديلات');
  await visible(page,'مراجعة الدمج');
  assert.equal(state.shoppingWrites.length,1);
  await button(page,'تأكيد الدمج');await visible(page,'قطعتان في السلة');
  assert.deepEqual(state.shopping.favorites,others);assert.equal(state.shoppingWrites.length,2);
  assert.equal(state.shoppingWrites[1].p_expected,fid(91));
  assert.notEqual(state.shoppingWrites[0].p_operation,state.shoppingWrites[1].p_operation);
  await page.reload();await visible(page,'قطعتان في السلة');
  assert.equal(state.shoppingWrites.length,2);assert.deepEqual(state.violations,[]);
 },true);
 await run('account-shopping-review-expired',{width:390,height:800},async(page,state)=>{
  await page.goto(base+'/cart');await visible(page,'منتج الاختبار 1');
  state.shopping={...state.shopping,revision:fid(91),favorites:[]};
  await button(page,'زيادة الكمية');await button(page,'دمج التعديلات');
  await visible(page,'مراجعة الدمج');
  state.shopping={...state.shopping,revision:fid(92),cart:[{variantId:fixtureOffers[0].variant_id,quantity:7}]};
  await button(page,'تأكيد الدمج');
  await visible(page,'تغيرت بيانات الحساب على جهاز آخر. اختر الاحتفاظ بنسخة الخادم ثم أعد التعديلات التي تريدها.');
  assert.equal(state.shoppingWrites.length,1);
  assert.equal(await page.getByRole('button',{name:'دمج التعديلات',exact:true}).count(),0);
  const queued=await page.evaluate(()=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('overback.shopping.pending.v1.')))));
  assert.equal(queued.write.operation,state.shoppingWrites[0].p_operation);
  assert.equal(state.shopping.cart[0].quantity,7);assert.deepEqual(state.violations,[]);
 },true);
 await run('account-shopping-lost-reply',{width:360,height:800},async(page,state)=>{
  await page.goto(base+'/cart');await visible(page,'منتج الاختبار 1');
  state.dropShoppingReply=true;await page.getByRole('button',{name:'زيادة الكمية',exact:true}).click();
  await visible(page,'هناك تعديل لم يتم تأكيد حفظه. أعد إرسال العملية نفسها قبل إجراء تعديل جديد.');
  assert.equal(state.shopping.cart[0].quantity,2);assert.equal(state.shoppingWrites.length,1);
  await button(page,'إعادة مزامنة التعديل');await visible(page,'قطعتان في السلة');
  await page.waitForFunction(()=>!Object.keys(localStorage).some(k=>k.startsWith('overback.shopping.pending.v1.')));
  assert.equal(state.shoppingWrites.length,2);assert.equal(state.shoppingWrites[0].p_operation,state.shoppingWrites[1].p_operation);
  assert.equal(state.shopping.cart[0].quantity,2);assert.deepEqual(state.violations,[]);
 },true);
 await run('profile-picture-review',{width:320,height:760},async(page,state)=>{
  await page.goto(base+'/my-shop');await page.getByRole('button',{name:'عرض الملف الشخصي',exact:true}).click();
  await button(page,'إضافة صورة');await buttonReady(page,'اختيار صورة شخصية');
  await page.locator('input[type=file]').setInputFiles(sampleImage);
  await visible(page,'راجع الصورة قبل حفظها في حسابك.');
  assert.equal(await page.getByText(/تاريخ التحويل/).count(),0);await noOverflow(page);
  await page.screenshot({path:join(artifacts,'profile-picture-review-320.png')});
  await button(page,'إزالة الصورة المختارة');await buttonReady(page,'اختيار صورة شخصية');
  assert.deepEqual(state.violations,[]);
 },true);
 await run('support-image-review',{width:360,height:800},async(page,state)=>{
  state.openThread=true;
  await page.goto(base+'/my-shop?section=support&target='+fid(81));await button(page,'إرفاق صورة بهذه الرسالة');
  await buttonReady(page,'اختيار صورة للمحادثة');
  await page.locator('input[type=file]').setInputFiles(sampleImage);
  await visible(page,'تأكد من وضوح الصورة وعدم احتوائها على بيانات حساسة.');
  assert.equal(await page.getByText(/تاريخ التحويل/).count(),0);await noOverflow(page);assert.ok(!state.attachment);
  await page.screenshot({path:join(artifacts,'support-image-review-360.png')});
  await button(page,'رفع هذه الصورة');await buttonReady(page,'عرض الصورة المرفقة');
  assert.ok(state.attachment);assert.deepEqual(state.violations,[]);
 },true);
 await run('checkout-transfer-compressed-preview',{width:320,height:800},async(page,state)=>{
  await openReceipt(page,state);
  const picker=page.locator('input[type=file]');
  await picker.setInputFiles(sampleImage);await buttonReady(page,'رفع هذه الصورة');
  await picker.setInputFiles({...sampleImage,buffer:samplePng.subarray(0,10)});
  await page.getByText(/تعذر تجهيز الصورة/).waitFor();
  assert.equal(await page.getByRole('button',{name:'رفع هذه الصورة'}).count(),0);
  assert.equal(state.proof,false);
  // Opaque noise makes a genuine PNG above 2 MiB without a large binary fixture.
  const originalSize=await page.locator('input[type=file]').evaluate(async input=>{
   const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=880;
   const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(canvas.width,canvas.height);
   for(let i=0;i<pixels.data.length;i+=65536)crypto.getRandomValues(pixels.data.subarray(i,i+65536));
   for(let i=3;i<pixels.data.length;i+=4)pixels.data[i]=255;
   ctx.putImageData(pixels,0,0);
   ctx.fillStyle='#3b206a';ctx.fillRect(0,310,1024,250);
   ctx.fillStyle='white';ctx.font='bold 66px sans-serif';ctx.textAlign='center';
   ctx.fillText('صورة اختبار',512,423);ctx.font='38px sans-serif';ctx.fillText('OVERBACK  •  QA',512,495);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
   const files=new DataTransfer();files.items.add(new File([blob],'large.png',{type:'image/png'}));
   input.files=files.files;input.dispatchEvent(new Event('change',{bubbles:true}));return blob.size;
  });
  assert.ok(originalSize>2*1024*1024);

  await page.getByText(/تم ضغط الصورة/).waitFor();
  const previewImage=page.locator('img[src^="blob:"]').first();
  const initialWidth=await previewImage.evaluate(img=>img.parentElement.getBoundingClientRect().width);
  await button(page,'معاينة بحجم أكبر');await buttonReady(page,'تصغير المعاينة');
  assert.ok(initialWidth>0);assert.ok(await previewImage.evaluate(img=>img.parentElement.getBoundingClientRect().width)>=initialWidth*1.9);
  const preview=await previewImage.evaluate(async image=>{
   const file=await (await fetch(image.src)).blob();
   const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
   return {type:file.type,size:file.size,hash:Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')};
  });
  assert.equal(preview.type,'image/jpeg');assert.ok(preview.size>0&&preview.size<=2*1024*1024);
  state.previewHash=preview.hash;assert.equal(state.proof,false);await noOverflow(page);
  await button(page,'تصغير المعاينة');await previewImage.evaluate(img=>img.scrollIntoView({block:'center'}));
  await page.screenshot({path:join(artifacts,'compressed-receipt-320.png')});
  await button(page,'رفع هذه الصورة');await visible(page,state.versioned?'تم رفع الصورة الأصلية. سيتم إرسال النسخة الأحدث للمراجعة.':'تم رفع الصورة. أدخل مرجع التحويل وأرسل الإيصال للمراجعة.');
  assert.deepEqual(state.calls,['quote','reserve','place-transfer','upload']);assert.deepEqual(state.violations,[]);
 },true);
 await run('checkout-transfer-receipt-from-cart',{width:360,height:800},async(page,state)=>{
  await openReceipt(page,state,true);
  await page.locator('input[type=file]').setInputFiles({name:'qa-receipt.png',mimeType:'image/png',buffer:samplePng});
  await button(page,'رفع هذه الصورة');await visible(page,state.versioned?'تم رفع الصورة الأصلية. سيتم إرسال النسخة الأحدث للمراجعة.':'تم رفع الصورة. أدخل مرجع التحويل وأرسل الإيصال للمراجعة.');
  await page.getByLabel('مرجع التحويل (مطلوب)',{exact:true}).fill('QA-123');
  await button(page,'إرسال إثبات الدفع');await visible(page,'بانتظار مراجعة التحويل');
  await visible(page,'تم إرسال الإيصال بنجاح. سيُراجع فريق المدفوعات التحويل قبل تأكيد الطلب. لا ترسل حوالة أخرى لهذا الطلب.');
  assert.deepEqual(state.calls,['quote','reserve','place-transfer','upload','submit']);assert.deepEqual(state.violations,[]);assert.deepEqual(state.shopping.cart,[]);assert.equal(state.shoppingWrites.length,1);
  assert.equal(await page.getByRole('button',{name:'إرسال إثبات الدفع',exact:true}).count(),0);
  await noOverflow(page);await page.screenshot({path:join(artifacts,'checkout-transfer-submitted-360.png')});
  // Reload the same order and verify the persisted server response, not an optimistic success label.
  await page.reload();await visible(page,'بانتظار مراجعة التحويل');assert.deepEqual(state.calls,['quote','reserve','place-transfer','upload','submit']);
  if(process.env.OVERBACK_QA_CORRECTION==='true'){
   assert.ok(state.versioned&&state.canCorrect);
   const path=state.orderId+'/receipt';
   state.correction={old_path:path,latest_path:path,note:'أعد رفع صورة واضحة يظهر فيها مرجع التحويل.',due_at:new Date(Date.now()+86400000).toISOString(),remaining:3,completed:false};
   await page.reload();
   const notice=page.getByText(/طلبت الإدارة تصحيح إثبات التحويل/);
   await notice.waitFor();assert.equal(await page.getByText(/تم إرسال الإيصال بنجاح/).count(),0);
   assert.equal(await page.getByLabel('مرجع التحويل الصحيح').count(),0);
   await notice.evaluate(el=>el.scrollIntoView({block:'center'}));await noOverflow(page);
   await page.screenshot({path:join(artifacts,'correction-request.png')});
   await page.locator('input[type=file]').setInputFiles(sampleImage);
   await button(page,'رفع هذه الصورة');
   const ref=page.getByLabel('مرجع التحويل الصحيح',{exact:true});await ref.fill('QA-456');
   await ref.evaluate(el=>el.scrollIntoView({block:'center'}));await noOverflow(page);
   await page.screenshot({path:join(artifacts,'correction-reference.png')});
   await button(page,'إعادة إرسال الإثبات');
   await page.getByText(/أرسلنا الإثبات المصحح للمراجعة/).waitFor();
   await page.reload();await page.getByText(/أرسلنا الإثبات المصحح للمراجعة/).waitFor();
   assert.equal(await page.getByRole('button',{name:'إعادة إرسال الإثبات'}).count(),0);
   assert.equal(state.reference,'QA-456');assert.deepEqual(state.violations,[]);
   console.log('PASS correction request, private replacement, revised reference and reload');
  }
  await page.goto(base+'/my-shop?section=orders');await visible(page,'متابعة حالة التحويل والإيصال');
  await page.getByRole('button',{name:'عرض تفاصيل طلب '+state.orderId.slice(0,8),exact:true}).click();
  await visible(page,'متابعة الدفع');await visible(page,'بانتظار مراجعة التحويل');
  const payment=await page.getByText('متابعة الدفع',{exact:true}).boundingBox();const status=await page.getByText('تتبع الطلب',{exact:true}).boundingBox();assert.ok(payment&&status&&payment.y<status.y,'Pending transfer action precedes delivery timeline');
  await noOverflow(page);assert.deepEqual(state.calls,['quote','reserve','place-transfer','upload','submit']);
 },true);
 await run('account-support-inbox-queries',{width:320,height:800},async(page,state)=>{
  await page.goto(base+'/my-shop?section=support&target='+fid(81));await visible(page,'رد الاختبار');assert.equal(state.supportReads,0,'Direct thread does not fetch list');assert.ok(state.threadReads>=1);await noOverflow(page);
  assert.equal(await page.getByRole('button',{name:'العودة إلى المحادثات',exact:true}).count(),1,'Single official back control on routed thread');await button(page,'العودة إلى المحادثات');await page.getByRole('button',{name:'تذكرة الاختبار · مغلقة',exact:true}).waitFor();assert.ok(state.supportReads>=1);
  const before=state.supportReads;await button(page,'محادثة جديدة');await page.getByLabel('عنوان المشكلة',{exact:true}).waitFor();assert.equal(state.supportReads,before);await noOverflow(page);
  await page.goto(base+'/my-shop?section=notifications');await visible(page,'رد جديد من خدمة العملاء');await button(page,'خيارات الإشعار');await button(page,'تحديد كمقروء');await page.getByRole('button',{name:'تحديد كمقروء',exact:true}).waitFor({state:'hidden'});await page.getByRole('button',{name:'فتح رد الدعم',exact:true}).waitFor();assert.equal(state.notificationReads,1);await noOverflow(page);assert.deepEqual(state.violations,[]);
 },true);
 await run('checkout-pending-transfer-payment-notice',{width:360,height:800},async(page,state)=>{
  state.previousTransfers=[{order_id:fid(973),status:'awaiting_proof'}];
  await page.goto(base+'/checkout');await visible(page,'مراجعة المبلغ');
  assert.equal(await page.getByText(/لديك طلب بانتظار إيصال الدفع/).count(),0);
  await button(page,'متابعة إلى الدفع');
  await visible(page,'لديك طلب بانتظار إيصال الدفع. أكمله قبل طلب تحويل جديد. يمكنك الدفع عند الاستلام.');
  await page.getByRole('button',{name:/متابعة الطلب #/}).waitFor();
  const transfer=page.getByRole('radio',{name:/بنك الاختبار المعزول/});
  await transfer.waitFor();assert.equal(await transfer.getAttribute('aria-disabled'),'true');
  await page.getByRole('radio',{name:/الدفع عند الاستلام/}).click();await visible(page,'تأكيد الطلب');assert.equal(await page.getByText(/لديك طلب بانتظار إيصال الدفع/).count(),0);assert.equal(state.placeAttempts,0);await noOverflow(page);
 },true);
 await run('checkout-submitted-transfer-limit',{width:360,height:800},async(page,state)=>{
  state.previousTransfers=[973,974,975].map(id=>({order_id:fid(id),status:'submitted'}));
  await page.goto(base+'/checkout');await visible(page,'مراجعة المبلغ');
  assert.equal(await page.getByText(/بلغت حد طلبات التحويل/).count(),0);
  await button(page,'متابعة إلى الدفع');
  await page.getByText(/بلغت حد طلبات التحويل قيد المراجعة/).waitFor();
  const transfer=page.getByRole('radio',{name:/بنك الاختبار المعزول/});
  await transfer.waitFor();assert.equal(await transfer.getAttribute('aria-disabled'),'true');
  await page.getByRole('radio',{name:/الدفع عند الاستلام/}).click();await visible(page,'تأكيد الطلب');
  assert.equal(await page.getByText(/بلغت حد طلبات التحويل/).count(),0);assert.equal(state.placeAttempts,0);await noOverflow(page);
 },true);
 await run('checkout-pending-transfer-recovery',{width:390,height:844},async(page,state)=>{
   state.placeFailure='pending_transfer_exists';
   await page.goto(base+'/cart');await button(page,'إتمام الطلب');await page.waitForURL('**/checkout');
   await visible(page,'عنوان التوصيل');await page.getByRole('radio',{name:/مستلم الاختبار/}).click();
   await visible(page,'مراجعة المبلغ');await button(page,'متابعة إلى الدفع');
   await page.getByRole('radio',{name:/بنك الاختبار المعزول/}).click();await button(page,'تأكيد الطلب');
   await visible(page,'لديك طلب تحويل سابق بانتظار الإيصال أو المراجعة. تابعه أو اختر الدفع عند الاستلام.');
   const submit=page.getByRole('button',{name:'تأكيد الطلب',exact:true});
   assert.ok(await submit.isDisabled()||await submit.getAttribute('aria-disabled')==='true','Failed purchase must not be submitted again without refresh');
   assert.equal(state.placeAttempts,1);assert.equal(state.order,null);assert.ok(state.hold);
   // Changing to COD must reconcile the existing hold before resetting the failed mutation.
   state.holdLookupFailure=true;
   await button(page,'تغيير طريقة الدفع');
   await visible(page,'تعذر التحقق من العملية السابقة. أعد المحاولة قبل إرسال طلب جديد.');
   assert.ok(state.holdLookupFailures>=1);
   assert.equal(state.placeAttempts,1);
   assert.ok(await submit.isDisabled()||await submit.getAttribute('aria-disabled')==='true');
   state.holdLookupFailure=false;state.placeFailure=null;
   await button(page,'تغيير طريقة الدفع');
   await page.getByRole('radio',{name:/الدفع عند الاستلام/}).waitFor();
   await page.getByRole('radio',{name:/الدفع عند الاستلام/}).click();
   await button(page,'تأكيد الطلب');await page.waitForURL(/\/checkout-result\?order=/);
   await visible(page,'تم تسجيل طلبك!');
   assert.equal(state.placeAttempts,2);assert.equal(state.order.payment_method,'cash_on_delivery');
   assert.deepEqual(state.violations,[]);
 },true);
 await run('checkout-live-coupon-cod',{width:390,height:844},async(page,state)=>{
  await page.goto(base+'/cart');await button(page,'إتمام الطلب');await page.waitForURL('**/checkout');
  await visible(page,'عنوان التوصيل');await page.getByRole('radio',{name:/مستلم الاختبار/}).click();
  await button(page,'لدي كوبون خصم');await page.getByLabel('رمز الكوبون (اختياري)',{exact:true}).fill('BADCODE');
  await button(page,'تطبيق الكوبون وتحديث الإجمالي');await visible(page,'تعذر حساب المعاينة. تحقق من الكوبون والعنوان وتوفر المنتجات.');
  assert.equal(await page.getByRole('button',{name:'متابعة إلى الدفع',exact:true}).count(),0);
  await page.getByLabel('رمز الكوبون (اختياري)',{exact:true}).fill('QA10');
  await button(page,'تطبيق الكوبون وتحديث الإجمالي');await visible(page,'الإجمالي بعد الخصم');await button(page,'متابعة إلى الدفع');
  await page.getByText(/تم تطبيق الكوبون QA10/).waitFor();
  await page.getByRole('radio',{name:/الدفع عند الاستلام/}).click();await button(page,'تأكيد الطلب');
  await page.waitForURL(/\/checkout-result\?order=/);await visible(page,'تم تسجيل طلبك!');
  assert.deepEqual(state.calls,['quote','coupon-quote','coupon-reserve','coupon-place-cod']);assert.equal(state.order.quote.total_yer,'1400');assert.deepEqual(state.violations,[]);
  await page.goto(base+'/cart');await visible(page,'سلتك فارغة');assert.deepEqual(state.shopping.cart,[]);await noOverflow(page);
 },true);
 await run('checkout-automatic-coupon-cod',{width:390,height:844},async(page,state)=>{
  state.automaticCoupon=true;
  await page.goto(base+'/cart');await button(page,'إتمام الطلب');await page.waitForURL('**/checkout');
  await visible(page,'عنوان التوصيل');await page.getByRole('radio',{name:/مستلم الاختبار/}).click();
  await visible(page,'تم اختيار أفضل كوبون مؤهل تلقائياً لهذه السلة. يمكنك إدخال كوبون آخر بدلاً منه وإعادة حساب الإجمالي.');
  await visible(page,'الإجمالي بعد الخصم');
  assert.deepEqual(state.calls,['automatic-quote']);assert.equal(state.hold,null);
  await button(page,'متابعة إلى الدفع');await page.getByText(/تم تطبيق الكوبون QA10/).waitFor();
  await page.getByRole('radio',{name:/الدفع عند الاستلام/}).click();await button(page,'تأكيد الطلب');
  await page.waitForURL(/\/checkout-result\?order=/);await visible(page,'تم تسجيل طلبك!');
  assert.deepEqual(state.calls,['automatic-quote','coupon-reserve','coupon-place-cod']);assert.equal(state.order.quote.total_yer,'1400');assert.deepEqual(state.shopping.cart,[]);assert.deepEqual(state.violations,[]);await noOverflow(page);
 },true);
 await run('checkout-coupon-price-changed',{width:390,height:844},async(page,state)=>{
  state.automaticCoupon=true;state.couponReservationChanged=true;
  await page.goto(base+'/checkout');await visible(page,'الإجمالي بعد الخصم');
  await button(page,'متابعة إلى الدفع');
  await visible(page,'تغير الخصم أو لم يعد الكوبون متاحاً. أعد حساب الإجمالي ووافق على السعر الجديد قبل الحجز.');
  assert.equal(state.hold,null);assert.equal(state.order,null);
  const reserve=page.getByRole('button',{name:'متابعة إلى الدفع',exact:true});
  assert.ok(await reserve.isDisabled()||await reserve.getAttribute('aria-disabled')==='true');
  await button(page,'إعادة حساب السعر والخصم');await visible(page,'الإجمالي بعد الخصم');
  await button(page,'متابعة إلى الدفع');await page.getByRole('radio',{name:/الدفع عند الاستلام/}).waitFor();
  assert.equal(state.placeAttempts,0);assert.ok(state.hold);assert.equal(state.order,null);assert.deepEqual(state.violations,[]);
 },true);
 await run('checkout-lost-order-reply',{width:390,height:844},async(page,state)=>{
  state.dropOrderReply=true;
  await page.goto(base+'/checkout');await visible(page,'مراجعة المبلغ');await button(page,'متابعة إلى الدفع');
  await page.getByRole('radio',{name:/الدفع عند الاستلام/}).click();await button(page,'تأكيد الطلب');await page.waitForURL(/\/checkout-result\?order=/);
  assert.equal(new URL(page.url()).searchParams.get('order'),state.orderId);await visible(page,'تم تسجيل طلبك!');
  assert.equal(state.placeAttempts,1,'Lost conversion reply must reconcile the order, not place twice');
  await page.goto(base+'/cart');await visible(page,'سلتك فارغة');assert.deepEqual(state.shopping.cart,[]);assert.deepEqual(state.violations,[]);
 },true);
 await run('checkout-cod-from-cart',{width:390,height:844},async(page,state)=>{
  await page.goto(base+'/cart');await button(page,'إتمام الطلب');await page.waitForURL('**/checkout');
  await visible(page,'عنوان التوصيل');await page.getByRole('radio',{name:/مستلم الاختبار/}).click();
  await visible(page,'مراجعة المبلغ');await button(page,'متابعة إلى الدفع');
  await page.getByRole('radio',{name:/الدفع عند الاستلام/}).click();await button(page,'تأكيد الطلب');
  await page.waitForURL(/\/checkout-result\?order=/);await visible(page,'تم تسجيل طلبك!');
  assert.deepEqual(state.calls,['quote','reserve','place-cod']);assert.deepEqual(state.violations,[]);await page.goto(base+'/cart');await visible(page,'سلتك فارغة');assert.deepEqual(state.shopping.cart,[]);assert.equal(state.shoppingWrites.length,1);await noOverflow(page);
  await page.goto(base+'/checkout-result?order='+state.orderId);await visible(page,'تم تسجيل طلبك!');await page.screenshot({path:join(artifacts,'checkout-cod-result-390.png')});
 },true);
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
console.log('Browser scenarios: '+passed+' passed, '+failures.length+' failed');
if(failures.length){for(const f of failures)console.error('FAILED '+f.name+': '+f.detail+' '+f.location);process.exitCode=1;}

