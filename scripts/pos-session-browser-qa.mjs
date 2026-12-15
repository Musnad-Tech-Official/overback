import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
const tooling=process.env.OVERBACK_BROWSER_TOOL_DIR;
if(!tooling)throw Error('Set OVERBACK_BROWSER_TOOL_DIR');
const {chromium}=createRequire(join(resolve(tooling),'package.json'))('playwright');
const source=await readFile(new URL('../apps/dashboard/src/app/orders/pos/new/cashier-session.mjs',import.meta.url));
const server=createServer((req,res)=>{
 if(req.url==='/cashier-session.mjs'){res.writeHead(200,{'Content-Type':'application/javascript','Cache-Control':'no-store'}).end(source);return}
 if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end('<!doctype html><html><body><h1>Local browser lease test</h1></body></html>');return}
 res.writeHead(404).end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
let browser;
const key='overback:pos:pending:v1:browser-qa';
async function claim(page,lockKey=key,unsupported=false){
 return page.evaluate(async({lockKey,unsupported})=>{
  const {claimCashierSession}=await import('/cashier-session.mjs');
  return new Promise(resolve=>{
   window.qaClose=claimCashierSession(unsupported?undefined:navigator.locks,lockKey,lease=>{window.qaLease=lease;resolve('acquired')},reason=>resolve(reason),error=>resolve('error:'+String(error)));
  });
 },{lockKey,unsupported});
}
try{
 browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
 const context=await browser.newContext();
 await context.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 const a=await context.newPage(),b=await context.newPage(),c=await context.newPage();
 await Promise.all([a.goto(base),b.goto(base),c.goto(base)]);
 assert.equal(await claim(a),'acquired');
 assert.equal(await a.evaluate(()=>window.qaLease.isActive()),true);
 // This marker is local test data, not a sale or customer record.
 await a.evaluate(k=>localStorage.setItem(k,'pending-reference'),key);
 assert.equal(await claim(b),'occupied');
 assert.equal(await claim(c,key+':other-user'),'acquired');
 await c.evaluate(()=>window.qaClose());
 assert.equal(await claim(c,key,true),'unsupported');
 await a.evaluate(()=>window.qaClose());
 assert.equal(await a.evaluate(()=>window.qaLease.isActive()),false);
 await b.waitForFunction(async k=>!(await navigator.locks.query()).held.some(l=>l.name===k),key);
 assert.equal(await claim(b),'acquired');
 assert.equal(await b.evaluate(k=>localStorage.getItem(k),key),'pending-reference');
 // A stale callback from the former owner must not be considered active.
 assert.equal(await a.evaluate(()=>window.qaLease.isActive()),false);
 await b.close();
 await a.waitForFunction(async k=>!(await navigator.locks.query()).held.some(l=>l.name===k),key);
 assert.equal(await claim(a),'acquired');
 assert.equal(await a.evaluate(k=>localStorage.getItem(k),key),'pending-reference');
 await a.evaluate(k=>{localStorage.removeItem(k);window.qaClose()},key);
 await context.close();
 console.log('PASS cashier browser lock: same user blocked, other user independent, unsupported fails closed, release/reopen and pending recovery, stale lease invalid');
}finally{await browser?.close();await new Promise(r=>server.close(r))}
