import {createServer} from 'node:http';
import {createHmac} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
import {join} from 'node:path';

const requireTool=createRequire(join(process.env.OVERBACK_BROWSER_TOOL_DIR,'package.json'));
const {chromium}=requireTool('playwright');
const output='/tmp/overback-dashboard-browser-qa';
await mkdir(output,{recursive:true});
let authRequests=0,releaseAuth,authStatus=400,logs='',child,browser;
let holdMetrics=false,releaseMetrics,metricsGate,metricRequests=0;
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
  req.resume();
  if(url.pathname==='/auth/v1/user'){json(res,200,qaUser);return;}
  if(url.pathname==='/rest/v1/staff_memberships'){json(res,200,[{role:'owner',active:true}]);return;}
  if(req.method==='HEAD'&&['/rest/v1/catalog_products','/rest/v1/catalog_categories','/rest/v1/inventory_balances','/rest/v1/inventory_suppliers','/rest/v1/customer_orders'].includes(url.pathname)){
   metricRequests++;if(holdMetrics)await metricsGate;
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
const env={...process.env,NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:'+auth.address().port,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_local_qa_only',OVERBACK_EMAIL_OTP_ENABLED:'false',NEXT_TELEMETRY_DISABLED:'1'};
function start(args){return spawn('pnpm',['--filter','@overback/dashboard','exec','next',...args],{env,stdio:['ignore','pipe','pipe'],detached:true});}
function capture(proc){for(const stream of [proc.stdout,proc.stderr])stream.on('data',chunk=>{logs=(logs+String(chunk)).slice(-200000)});}
async function until(fn,label,timeout=30000){const end=Date.now()+timeout;while(Date.now()<end){if(await fn())return;await sleep(100)}throw Error(label+' timed out');}
try{
 // Build and run the actual production Next.js dashboard with loopback-only Auth.
 const build=start(['build']);capture(build);
 const code=await new Promise((resolve,reject)=>{build.once('error',reject);build.once('exit',resolve)});
 assert.equal(code,0,'Dashboard production build failed');
 child=start(['start','--hostname','127.0.0.1','--port',String(port)]);capture(child);
 await until(async()=>{try{return (await fetch(base,{signal:AbortSignal.timeout(2000)})).ok}catch{return false}},'Next startup',90000);
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:390,height:844}});
 await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
 const page=await context.newPage();
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto(base,{waitUntil:'networkidle'});
 const manifest=await (await fetch(base+'/dashboard.webmanifest')).json();assert.equal(manifest.id,'/');assert.equal(manifest.start_url,'/');assert.equal(manifest.display,'standalone');
 assert.equal(await page.locator('link[rel=manifest]').getAttribute('href'),'/dashboard.webmanifest');
 await page.getByRole('button',{name:'تثبيت تطبيق الإدارة'}).waitFor();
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
 await page.locator('.admin-metric-value').first().waitFor();
 await until(async()=>await page.getByRole('status',{name:'جارٍ تحميل الإحصائيات'}).count()===0,'First metrics loaded');
 // Hold the actual authenticated REST HEAD queries, not the entire Next response.
 const previous=metricRequests;holdMetrics=true;metricsGate=new Promise(resolve=>{releaseMetrics=resolve});
 const reload=page.reload({waitUntil:'commit'});
 await reload;
 await until(()=>metricRequests>previous,'Held metrics requests');
 await page.getByRole('heading',{name:'نظرة عامة',exact:true}).waitFor();
 await page.getByRole('heading',{name:'إجراءات سريعة',exact:true}).waitFor();
 await page.getByRole('status',{name:'جارٍ تحميل الإحصائيات'}).waitFor();
 assert.equal(await page.locator('.admin-metric-value').count(),0);
 await page.screenshot({path:join(output,'staff-metrics-pending.png')});
 holdMetrics=false;releaseMetrics();
 await until(async()=>await page.locator('.admin-metric-value').count()===5,'All metrics visible');
 await until(async()=>await page.getByRole('status',{name:'جارٍ تحميل الإحصائيات'}).count()===0,'Metrics pending clears');
 await page.getByRole('button',{name:'بحث في لوحة الإدارة'}).click();
 const command=page.getByRole('dialog',{name:'بحث في لوحة الإدارة'});await command.waitFor();
 await command.getByRole('searchbox',{name:'البحث عن قسم'}).fill('الموردون');await command.getByRole('link',{name:/الموردون/}).waitFor();
 await until(async()=>await command.getByRole('link').count()===1,'Command results filtered');await page.keyboard.press('Escape');await command.waitFor({state:'hidden'});
 assert.equal(await page.getByRole('button',{name:'بحث في لوحة الإدارة'}).evaluate(el=>document.activeElement===el),true,'Command focus restored');
 await page.getByRole('button',{name:'بحث في لوحة الإدارة'}).click();await command.waitFor();assert.equal(await command.getByRole('searchbox').inputValue(),'');await command.getByRole('button',{name:'إغلاق',exact:true}).click();await command.waitFor({state:'hidden'});
 await page.getByRole('button',{name:'فتح القائمة'}).click();const drawer=page.getByRole('dialog',{name:'قائمة الإدارة'});await drawer.waitFor();
 await drawer.getByRole('button',{name:'توسيع المخزون والمشتريات'}).click();await drawer.getByRole('link',{name:'الموردون',exact:true}).waitFor();await page.keyboard.press('Escape');await drawer.waitFor({state:'hidden'});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Dashboard mobile overflow');
 const bar=page.getByRole('navigation',{name:'التنقل السريع'});await bar.waitFor();assert.ok(await bar.getByRole('link',{name:'الرئيسية'}).isVisible());
 await page.setViewportSize({width:360,height:780});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'360px overflow');
 await page.setViewportSize({width:1440,height:900});await bar.waitFor({state:'hidden'});assert.ok(await page.locator('.admin-sidebar').isVisible());assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Desktop overflow');
 assert.deepEqual(errors,[]);
 console.log('PASS: actual Next dashboard login pending, error recovery, rate-limit feedback, delayed navigation and authorized shell streaming before metrics.');
}catch(error){await writeFile(join(output,'failure.txt'),String(error.stack??error));throw error;}
finally{
 releaseAuth?.();releaseMetrics?.();
 await browser?.close();
 if(child?.pid){try{process.kill(-child.pid,'SIGTERM')}catch{}}
 auth.closeAllConnections();await new Promise(resolve=>auth.close(resolve));
 await writeFile(join(output,'next.log'),logs);
}
