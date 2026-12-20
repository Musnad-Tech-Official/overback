/* Network-only. No staff HTML, session responses, API calls or mutations in storage. */
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

function unavailable(timedOut, retryHere) {
  const reason = timedOut
    ? 'استغرق الموقع وقتًا طويلًا للرد. قد تعمل بقية المواقع بشكل طبيعي.'
    : 'لم يتمكّن المتصفح من تحميل لوحة الإدارة. قد تكون المشكلة في الموقع أو في الاتصال به.';
  return new Response(`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>أوفر باك | تعذّر فتح اللوحة</title>
<style>
body{margin:0;background:#f7f8fb;color:#221e36;font:16px system-ui;line-height:1.8;padding:20px}
main{max-width:390px;margin:12vh auto;padding:24px;border:1px solid #e8e7ef;border-radius:16px;background:white}
h1{font-size:21px}p{margin-bottom:24px}a{display:block;text-align:center;padding:11px;background:#673de6;color:white;border-radius:10px;text-decoration:none;font-weight:bold}
@media(prefers-color-scheme:dark){body{background:#151220;color:#f8f6fc}main{background:#211c30;border-color:#40384f}}
</style>
<main><h1>تعذر الوصول إلى أوفر باك</h1><p>${reason}</p>
<a href="${retryHere ? '' : '/'}">${retryHere ? 'إعادة المحاولة' : 'العودة للرئيسية'}</a></main></html>`, {
    status: 503,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
    },
  });
}

async function openPage(request, retryHere) {
  // Do not replay callbacks or impose navigation deadlines on downloads.
  if (!retryHere) {
    try { return await fetch(request, {cache: 'no-store'}); }
    catch { return unavailable(false, false); }
  }
  for (const deadline of [8000, 12000]) {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    if (request.signal?.aborted) return Response.error();
    request.signal?.addEventListener('abort', cancel, {once: true});
    const timer = setTimeout(cancel, deadline);
    try {
      // A real HTTP response belongs to the server, including login redirects and errors.
      return await fetch(request, {cache: 'no-store', signal: controller.signal});
    } catch {
      if (request.signal?.aborted) return Response.error();
      if (deadline === 12000 || self.navigator?.onLine === false) {
        return unavailable(controller.signal.aborted, true);
      }
    } finally {
      // Stop the timer at response headers. Never cut off a streamed Next.js body.
      clearTimeout(timer);
      request.signal?.removeEventListener('abort', cancel);
    }
  }
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(openPage(request, url.pathname === '/' || url.pathname === '/manage'));
});
