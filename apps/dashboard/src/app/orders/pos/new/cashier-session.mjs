// Shared with real Chromium regression tests. Web Locks coordinates only
// same-origin contexts in this browser profile. No unsafe fallback.
export function claimCashierSession(locks,key,onAcquired,onUnavailable,onError){
 let disposed=false,active=false,release=()=>{};
 const hold=new Promise(resolve=>{release=resolve});
 const close=()=>{disposed=true;active=false;release()};
 if(!locks){onUnavailable('unsupported');return close}
 void locks.request(key,{mode:'exclusive',ifAvailable:true},async lease=>{
  if(disposed)return;
  if(!lease){onUnavailable('occupied');return}
  try{
   active=true;
   onAcquired({isActive:()=>active&&!disposed});
   await hold;
  }catch(error){if(!disposed)onError(error)}
  finally{active=false}
 }).catch(error=>{if(!disposed)onError(error)});
 return close;
}
