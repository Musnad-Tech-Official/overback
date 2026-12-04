import type { SupabaseClient } from '@supabase/supabase-js';
export const validEmail = (v:string) => v.trim().length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
export function validPassword(v:string) {
  const chars=Array.from(v);
  if(chars.length<12||chars.length>72)return false;
  let bytes=0;
  for(const char of chars){
    const cp=char.codePointAt(0)!;
    if(cp>=0xd800&&cp<=0xdfff)return false;
    bytes+=cp<=0x7f?1:cp<=0x7ff?2:cp<=0xffff?3:4;
  }
  return bytes<=72;
}
export const validCode = (v:string) => /^[0-9]{6,8}$/.test(v.trim());

// Only use a fresh, nonpersistent publishable client for these operations.
export async function registerEmail(c:SupabaseClient,email:string,password:string) {
  if(!validEmail(email)||!validPassword(password)) return 'invalid';
  const {data,error}=await c.auth.signUp({email:email.trim(),password});
  if(data.session) {await c.auth.signOut({scope:'local'});return 'confirmation-required';}
  return error?'unavailable':'requested';
}
export async function confirmEmail(c:SupabaseClient,email:string,code:string) {
  if(!validEmail(email)||!validCode(code))return false;
  const {data,error}=await c.auth.verifyOtp({email:email.trim(),token:code.trim(),type:'email'});
  const ok=!error && Boolean(data.session && data.user?.email_confirmed_at && !data.user.is_anonymous && data.user.email?.toLowerCase()===email.trim().toLowerCase());
  if(data.session)await c.auth.signOut({scope:'local'});
  return ok;
}
export async function resetEmailPassword(c:SupabaseClient,email:string,code:string,password:string) {
  if(!validEmail(email)||!validCode(code)||!validPassword(password))return 'invalid';
  const {data,error}=await c.auth.verifyOtp({email:email.trim(),token:code.trim(),type:'recovery'});
  if(error||!data.session||!data.user?.email_confirmed_at||data.user.is_anonymous||data.user.email?.toLowerCase()!==email.trim().toLowerCase()){
    if(data.session)await c.auth.signOut({scope:'local'});
    return 'invalid-code';
  }
  try{
    const changed=await c.auth.updateUser({password});
    if(changed.error)return 'update-failed';
    try{const revoked=await c.auth.signOut({scope:'global'});return revoked.error?'changed-revoke-failed':'changed';}
    catch{return 'changed-revoke-failed';}
  }finally{await c.auth.signOut({scope:'local'}).catch(()=>{});}
}
