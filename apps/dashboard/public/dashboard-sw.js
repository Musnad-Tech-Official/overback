/* Network-only worker. Never store staff HTML, RSC, API responses or mutations. */
self.addEventListener('install',event=>{event.waitUntil(self.skipWaiting());});
self.addEventListener('activate',event=>{event.waitUntil(self.clients.claim());});
self.addEventListener('fetch',event=>{
 const r=event.request;
 if(r.method!=='GET'||r.mode!=='navigate'||new URL(r.url).origin!==self.location.origin)return;
 event.respondWith(fetch(r,{cache:'no-store'}).catch(()=>new Response(
 '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>أوفر باك — لا يوجد اتصال</title><style>body{font:18px system-ui;background:#f6f5fa;color:#221934;margin:0;padding:32px;line-height:1.8}main{max-width:420px;margin:12vh auto}a{display:inline-block;padding:12px 20px;background:#673de6;color:white;border-radius:12px}</style><main><h1>لا يوجد اتصال بالإنترنت</h1><p>تحتاج إدارة أوفر باك إلى اتصال آمن. لا يخزن هذا التطبيق سجلات الإدارة للعمل دون اتصال.</p><a href="/">إعادة المحاولة</a></main></html>',
 {status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"}})));
});
