import type { SupabaseClient } from '@supabase/supabase-js';
import {emailSchema,passwordSchema,otpSchema} from '@overback/validation';
export const validEmail=(v:string)=>emailSchema.safeParse(v).success;
export const validPassword=(v:string)=>passwordSchema.safeParse(v).success;
export const validCode=(v:string)=>otpSchema.safeParse(v).success;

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
    if(changed.error){
      if(changed.error.code==='same_password')return 'same-password';
      if(changed.error.code==='weak_password')return 'weak-password';
      return 'update-failed';
    }
    try{const revoked=await c.auth.signOut({scope:'global'});return revoked.error?'changed-revoke-failed':'changed';}
    catch{return 'changed-revoke-failed';}
  }finally{await c.auth.signOut({scope:'local'}).catch(()=>{});}
}

// Only expose specific password failures after successful recovery OTP and identity checks.
export function recoveryFailureMessage(status:string):string {
  switch(status){
    case 'same-password':return 'كلمة المرور الجديدة تطابق الحالية. اختر كلمة مرور مختلفة واطلب رمز استرداد جديداً.';
    case 'weak-password':return 'كلمة المرور الجديدة لا تستوفي شروط الأمان. اختر كلمة أقوى واطلب رمزاً جديداً.';
    case 'invalid-code':return 'رمز الاسترداد غير صالح أو منتهي الصلاحية. اطلب رمزاً جديداً.';
    case 'invalid':return 'تحقق من البريد والرمز وشروط كلمة المرور.';
    default:return 'تعذر تغيير كلمة المرور. اطلب رمزاً جديداً وحاول مرة أخرى.';
  }
}
