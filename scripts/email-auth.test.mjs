import test from 'node:test';
import assert from 'node:assert/strict';
import * as mobile from '../apps/mobile/src/lib/email-flows.ts';
import * as dashboard from '../apps/dashboard/src/lib/email-flows.ts';

const email='stage03@example.invalid', password='TestOnly!123456', code='123456';
function mock(overrides={}){
 const calls=[];
 const user={email,email_confirmed_at:'2026-12-04T00:00:00Z',is_anonymous:false};
 const methods={
  signUp:async()=>({data:{session:null},error:null}),
  verifyOtp:async()=>({data:{session:{user},user},error:null}),
  updateUser:async()=>({error:null}),
  signOut:async()=>({error:null}),
  ...overrides
 };
 const auth=Object.fromEntries(Object.entries(methods).map(([name,fn])=>[name,async(...args)=>{calls.push([name,...args]);return fn(...args);}]));
 return {client:{auth},calls};
}
for(const [name,flow] of [['mobile',mobile],['dashboard',dashboard]]){
 test(name+' validates email, code and UTF-8 password bounds',()=>{
  assert.equal(flow.validEmail(email),true);
  assert.equal(flow.validEmail('a b@example.invalid'),false);
  assert.equal(flow.validCode('12a456'),false);
  assert.equal(flow.validCode('123456'),true);
  assert.equal(flow.validPassword('short'),false);
  assert.equal(flow.validPassword('🙂'.repeat(18)),true);
  assert.equal(flow.validPassword('🙂'.repeat(19)),false);
  assert.equal(flow.validPassword('x'.repeat(72)),true);
  assert.equal(flow.validPassword('x'.repeat(73)),false);
 });
 test(name+' signup never accepts auto-confirmed session',async()=>{
  const {client,calls}=mock({signUp:async()=>({data:{session:{}},error:null})});
  assert.equal(await flow.registerEmail(client,email,password),'confirmation-required');
  assert.deepEqual(calls.map(c=>c[0]),['signUp','signOut']);
 });
 test(name+' invalid signup does not call API',async()=>{
  const {client,calls}=mock();
  assert.equal(await flow.registerEmail(client,email,'weak'),'invalid');
  assert.equal(calls.length,0);
 });
 test(name+' confirmation checks account and disposes temporary session',async()=>{
  const {client,calls}=mock();
  assert.equal(await flow.confirmEmail(client,email,code),true);
  assert.equal(calls[0][1].type,'email');
  assert.equal(calls[1][1].scope,'local');
  const wrong=mock({verifyOtp:async()=>({data:{session:{},user:{email:'other@example.invalid',email_confirmed_at:'yes'}},error:null})});
  assert.equal(await flow.confirmEmail(wrong.client,email,code),false);
 });
 test(name+' rejects invalid recovery and never changes password',async()=>{
  const {client,calls}=mock({verifyOtp:async()=>({data:{session:null,user:null},error:{message:'invalid'}})});
  assert.equal(await flow.resetEmailPassword(client,email,code,password),'invalid-code');
  assert.deepEqual(calls.map(c=>c[0]),['verifyOtp']);
 });
 test(name+' refuses recovery with wrong or anonymous identity',async()=>{
  for(const user of [{email:'other@example.invalid',email_confirmed_at:'yes'},{email,email_confirmed_at:'yes',is_anonymous:true},{email}]){
   const {client,calls}=mock({verifyOtp:async()=>({data:{session:{},user},error:null})});
   assert.equal(await flow.resetEmailPassword(client,email,code,password),'invalid-code');
   assert.equal(calls.some(c=>c[0]==='updateUser'),false);
  }
 });
 test(name+' recovery requires recovery OTP and revokes refresh sessions',async()=>{
  const {client,calls}=mock();
  assert.equal(await flow.resetEmailPassword(client,email,code,password),'changed');
  assert.equal(calls[0][1].type,'recovery');
  assert.equal(calls[1][0],'updateUser');
  assert.equal(calls[2][1].scope,'global');
  assert.equal(calls[3][1].scope,'local');
 });
 test(name+' update and revocation failures handled distinctly',async()=>{
  const bad=mock({updateUser:async()=>({error:{message:'failure'}})});
  assert.equal(await flow.resetEmailPassword(bad.client,email,code,password),'update-failed');
  assert.equal(bad.calls.at(-1)[1].scope,'local');
  const revoke=mock({signOut:async({scope})=>({error:scope==='global'?{message:'failure'}:null})});
  assert.equal(await flow.resetEmailPassword(revoke.client,email,code,password),'changed-revoke-failed');
 });
}

for(const [name,flow] of [['mobile',mobile],['dashboard',dashboard]]){
 test(name+' reports same password only after valid recovery OTP and disposes session',async()=>{
  const {client,calls}=mock({updateUser:async()=>({error:{code:'same_password',message:'not for display'}})});
  assert.equal(await flow.resetEmailPassword(client,email,'12345678',password),'same-password');
  assert.deepEqual(calls.map(c=>c[0]),['verifyOtp','updateUser','signOut']);
  assert.equal(calls.at(-1)[1].scope,'local');
  assert.match(flow.recoveryFailureMessage('same-password'),/تطابق الحالية/);
 });
 test(name+' maps weak password and expired recovery without exposing provider details',async()=>{
  const weak=mock({updateUser:async()=>({error:{code:'weak_password',message:'internal'}})});
  assert.equal(await flow.resetEmailPassword(weak.client,email,code,password),'weak-password');
  assert.match(flow.recoveryFailureMessage('weak-password'),/شروط الأمان/);
  const invalid=mock({verifyOtp:async()=>({data:{session:null,user:null},error:{code:'otp_expired'}})});
  assert.equal(await flow.resetEmailPassword(invalid.client,email,code,password),'invalid-code');
  assert.match(flow.recoveryFailureMessage('invalid-code'),/منتهي الصلاحية/);
  assert.deepEqual(invalid.calls.map(c=>c[0]),['verifyOtp']);
 });
}

test('app and dashboard use identical shared auth implementation',()=>{assert.equal(mobile.registerEmail,dashboard.registerEmail);assert.equal(mobile.validPassword,dashboard.validPassword);assert.equal(mobile.validPassword('x'.repeat(12)+'\ud800'),false);});

import {changeSignedInPassword,revokeOtherAccountSessions} from '../packages/api/email-flows.ts';
const accountId='00000000-0000-4000-8000-000000000001',newPassword='TestOnlyNew!123456';
function securityMock(overrides={}){
 const u={id:accountId,email,email_confirmed_at:'2026-12-04T00:00:00Z',is_anonymous:false};
 return mock({getUser:async()=>({data:{user:u},error:null}),updateUser:async()=>({data:{user:u},error:null}),...overrides});
}
test('account password uses Auth current_password, confirms identity, revokes only others',async()=>{
 const {client,calls}=securityMock();
 assert.equal(await changeSignedInPassword(client,accountId,password,newPassword,newPassword),'changed');
 assert.deepEqual(calls.map(c=>c[0]),['getUser','updateUser','getUser','signOut']);
 assert.deepEqual(calls[1][1],{password:newPassword,current_password:password});
 assert.equal(calls.at(-1)[1].scope,'others');
});
test('invalid password change and foreign account make no writes',async()=>{
 const a=securityMock();
 assert.equal(await changeSignedInPassword(a.client,accountId,password,'weak','weak'),'invalid');
 assert.equal(a.calls.length,0);
 assert.equal(await changeSignedInPassword(a.client,'other',password,newPassword,newPassword),'identity-changed');
 assert.deepEqual(a.calls.map(c=>c[0]),['getUser']);
});
test('current password failure never revokes sessions',async()=>{
 const a=securityMock({updateUser:async()=>({error:{code:'invalid_credentials'}})});
 assert.equal(await changeSignedInPassword(a.client,accountId,password,newPassword,newPassword),'current-password-invalid');
 assert.deepEqual(a.calls.map(c=>c[0]),['getUser','updateUser']);
});
test('password changed but revoke failure is not a failed password change',async()=>{
 const a=securityMock({signOut:async()=>({error:{message:'unavailable'}})});
 assert.equal(await changeSignedInPassword(a.client,accountId,password,newPassword,newPassword),'changed-revoke-failed');
});
test('account switch during password request never revokes replacement identity',async()=>{
 let own=true;const a=securityMock({updateUser:async()=>{own=false;return {data:{user:{id:accountId}},error:null}}});
 assert.equal(await changeSignedInPassword(a.client,accountId,password,newPassword,newPassword,()=>own),'changed-revoke-failed');
 assert.deepEqual(a.calls.map(c=>c[0]),['getUser','updateUser']);
});
test('other sessions revocation preserves current and rejects foreign identity',async()=>{
 const a=securityMock();
 assert.equal(await revokeOtherAccountSessions(a.client,accountId),'revoked');
 assert.equal(a.calls.at(-1)[1].scope,'others');
 const b=securityMock();assert.equal(await revokeOtherAccountSessions(b.client,'other'),'identity-changed');
 assert.deepEqual(b.calls.map(c=>c[0]),['getUser']);
});

import {requestOwnContactChange,checkOwnContactChange,confirmOwnContactChange,validAccountPhone} from '../packages/api/email-flows.ts';
test('phone format is strict international E.164',()=>{assert.equal(validAccountPhone('+967777000000'),true);assert.equal(validAccountPhone('777000000'),false);assert.equal(validAccountPhone('+0123456789'),false);});
test('request contact does not report confirmed until verified server read',async()=>{
 const a=securityMock();assert.equal(await requestOwnContactChange(a.client,accountId,'email','new@example.invalid'),'requested');assert.deepEqual(a.calls.map(c=>c[0]),['getUser','updateUser','getUser']);assert.deepEqual(a.calls[1][1],{email:'new@example.invalid'});
});
test('contact request rejects changed account before write',async()=>{const a=securityMock();assert.equal(await requestOwnContactChange(a.client,'wrong','email','new@example.invalid'),'identity-changed');assert.deepEqual(a.calls.map(c=>c[0]),['getUser']);});
test('email change may need both codes and cannot confirm unrelated address',async()=>{
 const a=securityMock({verifyOtp:async()=>({data:{user:null,session:null},error:null})});
 assert.equal(await confirmOwnContactChange(a.client,accountId,'email','new@example.invalid','other@example.invalid',code),'invalid');
 assert.equal(a.calls.some(c=>c[0]==='verifyOtp'),false);
 assert.equal(await confirmOwnContactChange(a.client,accountId,'email','new@example.invalid',email,code),'awaiting-confirmation');
 assert.equal(a.calls.find(c=>c[0]==='verifyOtp')[1].type,'email_change');
});
test('phone verification uses phone_change and exact verified account',async()=>{
 let verified=false;
 const a=securityMock({getUser:async()=>({data:{user:{id:accountId,email,email_confirmed_at:'yes',phone:verified?'967777000000':undefined,phone_confirmed_at:verified?'yes':undefined}},error:null}),verifyOtp:async()=>{verified=true;return {data:{user:{id:accountId}},error:null}}});
 assert.equal(await confirmOwnContactChange(a.client,accountId,'phone','+967777000000','+967777000000',code),'confirmed');
 assert.equal(a.calls.find(c=>c[0]==='verifyOtp')[1].type,'phone_change');
 assert.equal(await checkOwnContactChange(a.client,accountId,'phone','+967777000000'),'confirmed');
});

import {requestPhoneRecovery,resetPhonePassword} from '../packages/api/email-flows.ts';
const recoveryPhone='+967777000000',recoveryUser={id:accountId,email,email_confirmed_at:'yes',phone:'967777000000',phone_confirmed_at:'yes',is_anonymous:false};
test('phone recovery never creates an identity and does not enumerate numbers',async()=>{const a=mock({signInWithOtp:async()=>({error:{code:'user_not_found'}})});assert.equal(await requestPhoneRecovery(a.client,recoveryPhone),'requested');assert.deepEqual(a.calls,[['signInWithOtp',{phone:recoveryPhone,options:{shouldCreateUser:false,channel:'sms'}}]]);assert.equal(await requestPhoneRecovery(a.client,'777000000'),'invalid');assert.equal(a.calls.length,1)});
test('phone reset requires exact confirmed phone',async()=>{for(const user of [{...recoveryUser,phone:'967777111111'},{...recoveryUser,phone_confirmed_at:undefined},{...recoveryUser,is_anonymous:true}]){const a=mock({verifyOtp:async()=>({data:{session:{},user},error:null})});assert.equal(await resetPhonePassword(a.client,recoveryPhone,code,newPassword),'invalid-code');assert.deepEqual(a.calls.map(c=>c[0]),['verifyOtp','signOut']);assert.equal(a.calls.at(-1)[1].scope,'local')}});
test('phone reset verifies SMS OTP and revokes refresh sessions',async()=>{const a=mock({verifyOtp:async()=>({data:{session:{},user:recoveryUser},error:null}),updateUser:async()=>({data:{user:recoveryUser},error:null})});assert.equal(await resetPhonePassword(a.client,recoveryPhone,code,newPassword),'changed');assert.deepEqual(a.calls[0][1],{phone:recoveryPhone,token:code,type:'sms'});assert.deepEqual(a.calls.map(c=>c[0]),['verifyOtp','updateUser','signOut','signOut']);assert.equal(a.calls[2][1].scope,'global');assert.equal(a.calls[3][1].scope,'local')});
test('phone password update and session revocation failures are distinct',async()=>{const a=mock({verifyOtp:async()=>({data:{session:{},user:recoveryUser},error:null}),updateUser:async()=>({error:{code:'same_password'}})});assert.equal(await resetPhonePassword(a.client,recoveryPhone,code,newPassword),'same-password');assert.equal(a.calls.at(-1)[1].scope,'local');const b=mock({verifyOtp:async()=>({data:{session:{},user:recoveryUser},error:null}),updateUser:async()=>({data:{user:recoveryUser},error:null}),signOut:async({scope})=>({error:scope==='global'?{code:'failed'}:null})});assert.equal(await resetPhonePassword(b.client,recoveryPhone,code,newPassword),'changed-revoke-failed')});

import {registerPhone,confirmPhone} from '../packages/api/email-flows.ts';
test('phone signup refuses auto confirmation and uses SMS',async()=>{const a=mock({signUp:async()=>({data:{session:{}},error:null})});assert.equal(await registerPhone(a.client,recoveryPhone,password),'confirmation-required');assert.deepEqual(a.calls[0][1],{phone:recoveryPhone,password,options:{channel:'sms'}});assert.equal(a.calls.at(-1)[1].scope,'local')});
test('phone confirmation requires exact verified identity and cleans session',async()=>{const a=mock({verifyOtp:async()=>({data:{session:{},user:{...recoveryUser,email_confirmed_at:undefined}},error:null})});assert.equal(await confirmPhone(a.client,recoveryPhone,code),true);assert.equal(a.calls.at(-1)[1].scope,'local');const b=mock({verifyOtp:async()=>({data:{session:{},user:{...recoveryUser,phone:'967777111111'}},error:null})});assert.equal(await confirmPhone(b.client,recoveryPhone,code),false)});
test('phone-only confirmed account can recover its password',async()=>{const u={...recoveryUser,email_confirmed_at:undefined};const a=mock({verifyOtp:async()=>({data:{session:{},user:u},error:null}),updateUser:async()=>({data:{user:u},error:null})});assert.equal(await resetPhonePassword(a.client,recoveryPhone,code,newPassword),'changed')});
