import assert from 'node:assert/strict';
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
let browser;
async function visible(page,text){
 await page.getByText(text,{exact:true}).first().waitFor({state:'visible',timeout:20000});
}
async function button(page,text){await page.getByRole('button',{name:text,exact:true}).click({timeout:15000});}
async function completed(page){return page.evaluate(k=>JSON.parse(localStorage.getItem(k)??'null')?.state?.completed===true,key);}
async function noOverflow(page){assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Horizontal overflow');}
async function run(name,viewport,fn){
 const context=await browser.newContext({viewport,locale:'ar-YE',isMobile:true,hasTouch:true,reducedMotion:viewport.width===320?'reduce':'no-preference'});
 // The fixture is an offline, guest-only QA flow. Do not contact Supabase or other external services.
 await context.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 const page=await context.newPage();const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 try{await fn(page);assert.deepEqual(errors,[],'Uncaught browser errors');console.log('PASS '+name);}
 catch(error){await page.screenshot({path:join(artifacts,name+'-failure.png'),fullPage:true}).catch(()=>{});throw error;}
 finally{await context.close();}
}
try{
 browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
 await run('first-launch-and-persist',{width:390,height:844},async page=>{
  await page.goto(base+'/');
  await visible(page,titles[0]);assert.equal(new URL(page.url()).pathname,'/onboarding');
  for(let i=0;i<titles.length;i++){
   await visible(page,titles[i]);await noOverflow(page);
   await page.screenshot({path:join(artifacts,'intro-'+(i+1)+'.png')});
   if(i<titles.length-1)await button(page,'التالي');
  }
  await button(page,'ابدأ التسوّق');
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)??'null')?.state?.completed===true,key);
  await visible(page,'أقسام التسوق');
  const search=page.getByLabel('البحث',{exact:true});await search.waitFor();assert.ok((await search.boundingBox()).height>=44,'Search touch height');await noOverflow(page);
  await page.goto(base+'/');await visible(page,'أقسام التسوق');assert.equal(await completed(page),true);
  await page.getByRole('tab',{name:'السلة',exact:true}).click();await page.waitForURL('**/cart');await visible(page,'سلتك فارغة');await noOverflow(page);
  await page.getByRole('tab',{name:'المفضلة',exact:true}).click();await page.waitForURL('**/favorites');await noOverflow(page);
  await page.goto(base+'/browse?q=phone');await visible(page,'نتائج البحث');assert.equal(await page.getByLabel('البحث',{exact:true}).inputValue(),'phone');await noOverflow(page);
  await page.goto(base+'/product?id=invalid');await visible(page,'رابط المنتج غير صالح');
  await page.goto(base+'/my-shop');await visible(page,'حسابي وطلباتي');await noOverflow(page);
  // Screenshot-driven mobile UX: choose appearance without leaving account, with a compact RTL sheet.
  const appearance=page.getByRole('button',{name:/مظهر التطبيق/});await appearance.click();
  await page.getByRole('button',{name:'داكن',exact:true}).waitFor();await noOverflow(page);
  await page.screenshot({path:join(artifacts,'account-appearance-sheet.png')});
  await button(page,'داكن');await page.getByRole('button',{name:/مظهر التطبيق/}).waitFor();assert.equal(new URL(page.url()).pathname,'/my-shop');
  await noOverflow(page);await page.screenshot({path:join(artifacts,'account-dark.png')});
  await page.getByRole('button',{name:/مظهر التطبيق/}).click();await button(page,'فاتح');await noOverflow(page);
  await page.getByRole('button',{name:/مظهر التطبيق/}).click();await button(page,'النظام');await noOverflow(page);
  await page.goto(base+'/login?next=cart');await visible(page,'مرحباً بعودتك');await button(page,'متابعة التسوق كضيف');await page.waitForURL('**/cart');await visible(page,'سلتك فارغة');
  await page.goto(base+'/onboarding-preview');await visible(page,titles[0]);await button(page,'إغلاق المعاينة');
  await visible(page,'معرض المكونات');assert.equal(await completed(page),true);
  await page.goto(base+'/account');await visible(page,'مرحباً بعودتك');assert.equal(new URL(page.url()).pathname,'/login');
  await page.goto(base+'/checkout');await visible(page,'مرحباً بعودتك');assert.equal(new URL(page.url()).pathname,'/login');
  await page.goto(base+'/checkout-result?order=507eb380-0000-4000-8000-000000000001');await visible(page,'مرحباً بعودتك');assert.equal(new URL(page.url()).pathname,'/login');
 });
 await run('preview-does-not-complete-and-skip',{width:320,height:640},async page=>{
  await page.goto(base+'/onboarding-preview');await visible(page,titles[0]);await noOverflow(page);
  await button(page,'إغلاق المعاينة');await visible(page,'معرض المكونات');assert.equal(await completed(page),false);
  await page.goto(base+'/');await visible(page,titles[0]);await button(page,'تخطي');
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)??'null')?.state?.completed===true,key);
  await visible(page,'أقسام التسوق');await page.reload();await visible(page,'أقسام التسوق');
 });
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
