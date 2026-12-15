import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const {chromium}=createRequire(join(process.env.OVERBACK_BROWSER_TOOL_DIR,'package.json'))('playwright');
const output='/tmp/overback-live-preview-audit';
await mkdir(output,{recursive:true});
const targets=[
 {name:'store',base:'https://overback-web.vercel.app',paths:['/','/login','/design-gallery']},
 {name:'dashboard',base:'https://overback-dashboard.vercel.app',paths:['/','/design-gallery']}
];
const sizes=[{width:360,height:800},{width:768,height:1024},{width:1440,height:900}];
const results=[];
const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
async function inspect(page,target,viewport,route,suffix=''){
 const key=target.name+'-'+viewport.width+'-'+(route==='/'?'home':route.slice(1))+suffix;
 const metrics=await page.evaluate(()=>{
  const root=document.documentElement,body=document.body;
  const visible=e=>{const r=e.getBoundingClientRect();const s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'};
  const controls=[...document.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,[role=button]')].filter(visible);
  const small=controls.filter(e=>{const r=e.getBoundingClientRect();return r.width<24||r.height<24}).length;
  const unnamed=controls.filter(e=>!((e.getAttribute('aria-label')||e.getAttribute('aria-labelledby')||e.getAttribute('title')||e.textContent||e.getAttribute('placeholder')||'').trim())&&!(e.labels?.length)).length;
  return {rtl:root.dir==='rtl'||getComputedStyle(body).direction==='rtl',lang:root.lang,overflow:Math.max(0,root.scrollWidth-innerWidth),controls:controls.length,smallTargets:small,smallTargetDetails:controls.filter(e=>{const r=e.getBoundingClientRect();return r.width<24||r.height<24}).slice(0,8).map(e=>({tag:e.tagName,role:e.getAttribute('role'),name:(e.getAttribute('aria-label')||e.textContent||'').trim().slice(0,80),width:Math.round(e.getBoundingClientRect().width),height:Math.round(e.getBoundingClientRect().height)})),possibleUnnamed:unnamed,brokenImages:[...document.images].filter(i=>i.complete&&i.naturalWidth===0).length,domReadyMs:Math.round(performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd??0)};
 });
 await page.screenshot({path:join(output,key+'.png'),fullPage:true,animations:'disabled',timeout:15000});
 return metrics;
}
try{
 for(const target of targets)for(const viewport of sizes){
  const context=await browser.newContext({viewport,locale:'ar-YE',hasTouch:viewport.width<800});
  const page=await context.newPage();
  // Fresh guest only: never enter credentials, create orders, submit forms or mutate records.
  for(const route of target.paths){
   let errors=0,failedRequests=0;
   const onError=()=>errors++;const onFailed=()=>failedRequests++;
   page.on('pageerror',onError);page.on('requestfailed',onFailed);
   const result={site:target.name,width:viewport.width,route};
   try{
    const response=await page.goto(target.base+route,{waitUntil:'domcontentloaded',timeout:30000});
    await page.locator('body').waitFor({state:'visible',timeout:15000});
    await page.evaluate(()=>document.fonts.ready).catch(()=>{});
    // A successful HTTP response alone does not prove hydration. Wait for actual route content.
    if(target.name==='store'){
     const expected=route==='/design-gallery'?['معرض المكونات']:route==='/login'?['مرحباً بعودتك']:['كل ما تحتاجه، في مكان واحد','أقسام التسوق','المتابعة كضيف'];
     await page.waitForFunction(labels=>labels.some(label=>document.body.innerText.includes(label)),expected,{timeout:25000});
    }else{
     if(route==='/'){
      // Accept either deployed login heading during an intentional preview rollout.
      // Assert the actual sign-in form, not just the brand heading or an HTTP 200.
      await page.getByRole('heading',{name:/^(تسجيل الدخول|لوحة إدارة أوفر باك)$/}).first().waitFor({timeout:20000});
      await page.locator('input[type=email][name=email]').waitFor({state:'visible',timeout:20000});
      await page.locator('input[type=password][name=password]').waitFor({state:'visible',timeout:20000});
      await page.getByRole('button',{name:'تسجيل الدخول',exact:true}).waitFor({state:'visible',timeout:20000});
     }else await page.locator('button').first().waitFor({state:'visible',timeout:20000});
    }
    const skip=page.getByRole('button',{name:'تخطي',exact:true});
    if(target.name==='store'&&route==='/'&&await skip.isVisible()){
     result.onboarding=await inspect(page,target,viewport,route,'-onboarding');
     await skip.click({timeout:10000});
    }
    if(target.name==='store'&&route==='/'){
     // The current onboarding ends at a separate entry-choice screen. Older
     // previews may proceed directly to home. Never write remote customer data.
     await page.waitForFunction(()=>document.body.innerText.includes('المتابعة كضيف')||document.body.innerText.includes('أقسام التسوق'),null,{timeout:25000});
     const guest=page.getByRole('button',{name:'المتابعة كضيف',exact:true});
     if(await guest.isVisible()){
      result.welcome=await inspect(page,target,viewport,route,'-welcome');
      await guest.click({timeout:10000});
     }
     await page.getByText('أقسام التسوق',{exact:true}).first().waitFor({state:'visible',timeout:25000});
     const regionSheet=page.getByTestId('region-selection-sheet');
     if(await regionSheet.isVisible()){
      await regionSheet.getByRole('button',{name:'لاحقاً',exact:true}).click({timeout:10000});
      await regionSheet.waitFor({state:'hidden',timeout:15000});
     }
     result.guestNavigation=true;
    }
    Object.assign(result,{http:response?.status()??0,...await inspect(page,target,viewport,route)});
   }catch(error){result.failed=true;result.reason=String(error?.message??error).slice(0,240);await page.screenshot({path:join(output,target.name+'-'+viewport.width+'-'+(route==='/'?'home':route.slice(1))+'-failed.png'),fullPage:true,timeout:10000}).catch(()=>{});}
   result.pageErrors=errors;result.failedRequests=failedRequests;
   page.off('pageerror',onError);page.off('requestfailed',onFailed);
   results.push(result);console.log(JSON.stringify(result));
  }
  await context.close();
 }
}finally{await browser.close();}
await writeFile(join(output,'report.json'),JSON.stringify(results,null,2));
const failed=results.some(r=>r.failed||r.http>=400||r.http===0||r.pageErrors>0||r.overflow>1||r.controls===0);
if(failed)process.exitCode=1;
