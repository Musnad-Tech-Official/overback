// Pure protocol helpers, tested by Node and used by the Edge Function.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const token=/^(?:ExpoPushToken|ExponentPushToken)\[[A-Za-z0-9_-]{8,200}\]$/;
export const validJob=j=>!!j&&uuid.test(j.id??'')&&uuid.test(j.lease??'')&&
 ((j.mode==='send'&&token.test(j.token??'')&&j.receipt_id===null)||(j.mode==='receipt'&&j.token===null&&uuid.test(j.receipt_id??'')));
export function payload(j){
 if(!validJob(j)||j.mode!=='send')throw Error('invalid push job');
 // Generic lock-screen content only. Never expose order, support or customer details.
 return {to:j.token,title:'أوفر باك',body:'لديك تحديث جديد. افتح التطبيق للاطلاع عليه.',sound:'default',channelId:'overback-updates',ttl:3600,data:{kind:'inbox'}};
}
export function classifySend(httpOk,body){
 if(!httpOk)return {outcome:'uncertain',receipt:null};
 const t=body?.data;
 if(t?.status==='ok'&&uuid.test(t.id??''))return {outcome:'ticket',receipt:t.id};
 if(t?.status==='error')return {outcome:t.details?.error==='DeviceNotRegistered'?'unregistered':'failed',receipt:null};
 return {outcome:'uncertain',receipt:null};
}
export function classifyReceipt(httpOk,body,id){
 if(!httpOk)return {outcome:'retry',receipt:null};
 const r=body?.data?.[id];
 if(r?.status==='ok')return {outcome:'delivered',receipt:null};
 if(r?.status==='error')return {outcome:r.details?.error==='DeviceNotRegistered'?'unregistered':'failed',receipt:null};
 return {outcome:'retry',receipt:null};
}
