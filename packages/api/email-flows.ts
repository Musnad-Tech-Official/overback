import type { SupabaseClient } from '@supabase/supabase-js';
import {emailSchema,passwordSchema,otpSchema,accountPhoneSchema,displayNameSchema} from '@overback/validation';
export const validEmail=(v:string)=>emailSchema.safeParse(v).success;
export const validPassword=(v:string)=>passwordSchema.safeParse(v).success;
export const validCode=(v:string)=>otpSchema.safeParse(v).success;

// Only use a fresh, nonpersistent publishable client for these operations.
export async function registerEmail(c:SupabaseClient,email:string,password:string,displayName?:string) {
  if(!validEmail(email)||!validPassword(password)) return 'invalid';
  const name=displayName===undefined?null:displayNameSchema.safeParse(displayName);if(name&&!name.success)return 'invalid';
  const {data,error}=await c.auth.signUp({email:email.trim(),password,...(name?.success?{options:{data:{full_name:name.data}}}:{})});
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

export type AccountSecurityResult='invalid'|'identity-changed'|'current-password-invalid'|'same-password'|'weak-password'|'reauthentication-required'|'update-failed'|'changed'|'changed-revoke-failed'|'revoked'|'revoke-failed';
async function ownVerifiedAccount(c:SupabaseClient,expectedId:string,stillOwn:()=>boolean){
 if(!expectedId||!stillOwn())return false;
 const {data,error}=await c.auth.getUser();
 return !error&&data.user?.id===expectedId&&!data.user.is_anonymous&&Boolean(data.user.email_confirmed_at||data.user.phone_confirmed_at)&&stillOwn();
}
// Supabase JS >=2.102 supports current_password verified by Auth server.
// Do not use a second client with an unverified session or retain credentials in a mutation cache.
export async function changeSignedInPassword(c:SupabaseClient,expectedId:string,current:string,next:string,repeat:string,stillOwn:()=>boolean=()=>true):Promise<AccountSecurityResult>{
 if(!current||current.length>1024||!validPassword(next)||next!==repeat)return 'invalid';
 if(current===next)return 'same-password';
 try{
  if(!await ownVerifiedAccount(c,expectedId,stillOwn))return 'identity-changed';
  const {data,error}=await c.auth.updateUser({password:next,current_password:current});
  if(error){
   if(error.code==='same_password')return 'same-password';
   if(error.code==='weak_password')return 'weak-password';
   if(error.code==='reauthentication_needed'||error.code==='reauthentication_not_valid')return 'reauthentication-required';
   if(error.code==='invalid_credentials'||error.code==='current_password_invalid'||error.code==='current_password_required')return 'current-password-invalid';
   return 'update-failed';
  }
  // Never revoke another account if the active identity changes while the request is in flight.
  if(data.user?.id!==expectedId||!stillOwn())return 'changed-revoke-failed';
  try{if(!await ownVerifiedAccount(c,expectedId,stillOwn))return 'changed-revoke-failed';const {error:revoke}=await c.auth.signOut({scope:'others'});return revoke?'changed-revoke-failed':'changed';}catch{return 'changed-revoke-failed'}
 }catch{return 'update-failed'}
}
export async function revokeOtherAccountSessions(c:SupabaseClient,expectedId:string,stillOwn:()=>boolean=()=>true):Promise<AccountSecurityResult>{
 try{if(!await ownVerifiedAccount(c,expectedId,stillOwn))return 'identity-changed';const {error}=await c.auth.signOut({scope:'others'});return error?'revoke-failed':'revoked';}catch{return 'revoke-failed'}
}
export function accountSecurityMessage(result:AccountSecurityResult){
 switch(result){
  case 'changed':return 'تم تغيير كلمة المرور وإنهاء الجلسات الأخرى.';
  case 'changed-revoke-failed':return 'تم طلب تغيير كلمة المرور بنجاح، لكن لم نتأكد من إنهاء الجلسات الأخرى. يمكنك محاولة إنهائها مجدداً.';
  case 'revoked':return 'تم إنهاء جلسات الأجهزة الأخرى. قد تبقى رموز الوصول الصادرة صالحة حتى انتهاء مدتها.';
  case 'identity-changed':return 'تغيرت جلسة الحساب أو انتهت. أعد تسجيل الدخول.';
  case 'invalid':return 'تحقق من كلمة المرور الحالية ومطابقة الجديدة وشروطها (12 حرفاً على الأقل و72 بايت كحد أقصى).';
  case 'same-password':return 'اختر كلمة مرور مختلفة عن الحالية.';
  case 'weak-password':return 'كلمة المرور الجديدة لا تستوفي شروط الأمان.';
  case 'current-password-invalid':return 'تعذر التحقق من كلمة المرور الحالية.';
  case 'reauthentication-required':return 'يتطلب الحساب تحققاً إضافياً. استخدم استرداد كلمة المرور للتحقق من البريد.';
  case 'revoke-failed':return 'تعذر تأكيد إنهاء الجلسات الأخرى. أعد المحاولة.';
  default:return 'تعذر تأكيد تغيير كلمة المرور. تحقق من الاتصال وحالة الحساب قبل إعادة المحاولة.';
 }
}

export type ContactKind='email'|'phone';
export type ContactChangeResult='invalid'|'identity-changed'|'requested'|'awaiting-confirmation'|'confirmed'|'unavailable';
export const validAccountPhone=(v:string)=>accountPhoneSchema.safeParse(v).success;
function normalizeContact(kind:ContactKind,value:string){return kind==='email'?value.trim().toLowerCase():value.trim()}
function contactMatches(kind:ContactKind,user:{email?:string;phone?:string;email_confirmed_at?:string;phone_confirmed_at?:string},target:string){
 return kind==='email'?!!user.email_confirmed_at&&user.email?.toLowerCase()===target:!!user.phone_confirmed_at&&user.phone?.replace(/^\+?/,'+')===target;
}
export async function requestOwnContactChange(c:SupabaseClient,expectedId:string,kind:ContactKind,target:string,stillOwn:()=>boolean=()=>true):Promise<ContactChangeResult>{
 const value=normalizeContact(kind,target);
 if(!(kind==='email'?validEmail(value):validAccountPhone(value)))return 'invalid';
 try{
  if(!await ownVerifiedAccount(c,expectedId,stillOwn))return 'identity-changed';
  const {data,error}=await c.auth.updateUser(kind==='email'?{email:value}:{phone:value});
  if(error)return 'unavailable';
  if(data.user?.id!==expectedId||!stillOwn())return 'identity-changed';
  // Even if an update response contains a changed identity, only report it
  // after an independent server read verifies the actual confirmed contact.
  return await checkOwnContactChange(c,expectedId,kind,value,stillOwn)==='confirmed'?'confirmed':'requested';
 }catch{return 'unavailable'}
}
export async function checkOwnContactChange(c:SupabaseClient,expectedId:string,kind:ContactKind,target:string,stillOwn:()=>boolean=()=>true):Promise<ContactChangeResult>{
 try{
  if(!stillOwn())return 'identity-changed';
  const {data,error}=await c.auth.getUser();
  if(error||!data.user)return 'unavailable';
  if(data.user.id!==expectedId||data.user.is_anonymous||!stillOwn())return 'identity-changed';
  return contactMatches(kind,data.user,normalizeContact(kind,target))?'confirmed':'awaiting-confirmation';
 }catch{return 'unavailable'}
}
export async function confirmOwnContactChange(c:SupabaseClient,expectedId:string,kind:ContactKind,target:string,verificationAddress:string,code:string,stillOwn:()=>boolean=()=>true):Promise<ContactChangeResult>{
 const value=normalizeContact(kind,target),address=normalizeContact(kind,verificationAddress);
 if(!validCode(code)||!(kind==='email'?validEmail(value)&&validEmail(address):validAccountPhone(value)&&address===value))return 'invalid';
 try{
  if(!await ownVerifiedAccount(c,expectedId,stillOwn))return 'identity-changed';
  const {data:before,error:beforeError}=await c.auth.getUser();
  if(beforeError||before.user?.id!==expectedId||!stillOwn())return 'identity-changed';
  if(kind==='email'&&address!==value&&address!==before.user.email?.toLowerCase())return 'invalid';
  const {data,error}=await c.auth.verifyOtp(kind==='email'?{email:address,token:code.trim(),type:'email_change'}:{phone:value,token:code.trim(),type:'phone_change'});
  if(error)return 'unavailable';
  if(data.user&&data.user.id!==expectedId)return 'identity-changed';
  if(!stillOwn())return 'identity-changed';
  return checkOwnContactChange(c,expectedId,kind,value,stillOwn);
 }catch{return 'unavailable'}
}

// Recovery for an already-linked verified phone; never creates a new Auth identity.
// Use a fresh, nonpersistent client, separate from the signed-in app session.
export async function requestPhoneRecovery(c:SupabaseClient,phone:string){
 if(!validAccountPhone(phone))return 'invalid';
 try{await c.auth.signInWithOtp({phone:phone.trim(),options:{shouldCreateUser:false,channel:'sms'}});}catch{}
 // Avoid revealing whether the number is registered; provider rate limits still apply.
 return 'requested';
}
export async function resetPhonePassword(c:SupabaseClient,phone:string,code:string,password:string){
 if(!validAccountPhone(phone)||!validCode(code)||!validPassword(password))return 'invalid';
 const {data,error}=await c.auth.verifyOtp({phone:phone.trim(),token:code.trim(),type:'sms'});
 if(error||!data.session||!data.user||data.user.is_anonymous||!contactMatches('phone',data.user,phone.trim()) ){if(data.session)await c.auth.signOut({scope:'local'}).catch(()=>{});return 'invalid-code';}
 try{
  const changed=await c.auth.updateUser({password});
  if(changed.error){if(changed.error.code==='same_password')return 'same-password';if(changed.error.code==='weak_password')return 'weak-password';return 'update-failed';}
  if(changed.data.user?.id!==data.user.id)return 'changed-revoke-failed';
  try{const result=await c.auth.signOut({scope:'global'});return result.error?'changed-revoke-failed':'changed';}catch{return 'changed-revoke-failed';}
 }finally{await c.auth.signOut({scope:'local'}).catch(()=>{});}
}

// Phone signup follows the same nonpersistent, explicit confirmation boundary as email signup.
export async function registerPhone(c:SupabaseClient,phone:string,password:string,displayName?:string){
 if(!validAccountPhone(phone)||!validPassword(password))return 'invalid';
 const name=displayName===undefined?null:displayNameSchema.safeParse(displayName);if(name&&!name.success)return 'invalid';
 const {data,error}=await c.auth.signUp({phone:phone.trim(),password,options:{channel:'sms',...(name?.success?{data:{full_name:name.data}}:{})}});
 if(data.session){await c.auth.signOut({scope:'local'}).catch(()=>{});return 'confirmation-required';}
 return error?'unavailable':'requested';
}
export async function confirmPhone(c:SupabaseClient,phone:string,code:string){
 if(!validAccountPhone(phone)||!validCode(code))return false;
 const {data,error}=await c.auth.verifyOtp({phone:phone.trim(),token:code.trim(),type:'sms'});
 const ok=!error&&!!data.session&&!!data.user&&!data.user.is_anonymous&&contactMatches('phone',data.user,phone.trim());
 if(data.session)await c.auth.signOut({scope:'local'}).catch(()=>{});
 return ok;
}
