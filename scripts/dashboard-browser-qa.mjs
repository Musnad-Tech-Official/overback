import {createServer} from 'node:http';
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
const auth=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');
 if(req.method==='POST'&&url.pathname==='/auth/v1/token'&&url.searchParams.get('grant_type')==='password'){
  authRequests++;
  req.resume();
  await new Promise(resolve=>{releaseAuth=resolve});
  res.writeHead(authStatus,{'Content-Type':'application/json','x-sb-error-code':authStatus===429?'over_request_rate_limit':'invalid_credentials'});
  res.end(JSON.stringify({code:authStatus===429?'over_request_rate_limit':'invalid_credentials',msg:'Local test rejection'}));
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
 const email=page.locator('input[name=email]'),password=page.locator('input[name=password]');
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
 assert.deepEqual(errors,[]);
 console.log('PASS: actual Next dashboard login pending, error recovery, rate-limit feedback and delayed client navigation.');
}catch(error){await writeFile(join(output,'failure.txt'),String(error.stack??error));throw error;}
finally{
 releaseAuth?.();
 await browser?.close();
 if(child?.pid){try{process.kill(-child.pid,'SIGTERM')}catch{}}
 auth.closeAllConnections();await new Promise(resolve=>auth.close(resolve));
 await writeFile(join(output,'next.log'),logs);
}
