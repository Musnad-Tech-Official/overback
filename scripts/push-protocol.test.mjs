import test from 'node:test';
import assert from 'node:assert/strict';
import {validJob,payload,classifySend,classifyReceipt} from '../supabase/functions/overback-push-dispatch/protocol.mjs';
const id='00000000-0000-4000-8000-000000000001',lease='00000000-0000-4000-8000-000000000002',receipt='00000000-0000-4000-8000-000000000003';
const job={id,lease,mode:'send',token:'ExpoPushToken[QA_not_a_real_device]',receipt_id:null};
test('lock-screen content is generic, independent of caller extras',()=>{
 assert.equal(validJob(job),true);assert.deepEqual(payload({...job,customer_id:'secret',order_id:'secret',body:'secret'}),payload(job));
 assert.deepEqual(payload(job).data,{kind:'inbox'});assert.equal(validJob({...job,token:'https://example.invalid'}),false);
});
test('send response must contain a confirmed Expo ticket',()=>{
 assert.deepEqual(classifySend(true,{data:{status:'ok',id:receipt}}),{outcome:'ticket',receipt});
 assert.equal(classifySend(true,{data:{status:'ok',id:'bad'}}).outcome,'uncertain');
 assert.equal(classifySend(false,null).outcome,'uncertain');
 assert.equal(classifySend(true,{data:{status:'error',details:{error:'DeviceNotRegistered'}}}).outcome,'unregistered');
});
test('receipt lookup is retriable without repeating send',()=>{
 assert.equal(validJob({...job,mode:'receipt',token:null,receipt_id:receipt}),true);
 assert.equal(validJob({...job,mode:'receipt',receipt_id:receipt}),false);
 assert.equal(classifyReceipt(true,{data:{[receipt]:{status:'ok'}}},receipt).outcome,'delivered');
 assert.equal(classifyReceipt(true,{data:{}},receipt).outcome,'retry');
 assert.equal(classifyReceipt(false,null,receipt).outcome,'retry');
 assert.equal(classifyReceipt(true,{data:{[receipt]:{status:'error',details:{error:'DeviceNotRegistered'}}}},receipt).outcome,'unregistered');
});

import {registrationIds, replaceRegistration} from '../apps/mobile/src/lib/push-registration.ts';

test('rotation retains the old registration on network failure and retries cleanup',async()=>{
 let state=id,failed=true;
 const removed=[];
 const store={
  save:async ids=>{state=ids.join(',')||null},
  remove:async old=>{if(failed)throw Error('offline');removed.push(old)}
 };
 await assert.rejects(replaceRegistration(store,registrationIds(state),lease),/offline/);
 assert.deepEqual(registrationIds(state),[lease,id]);
 failed=false;
 await replaceRegistration(store,registrationIds(state),lease);
 assert.equal(state,lease);
 await replaceRegistration(store,registrationIds(state),lease);
 assert.deepEqual(removed,[id]);
 await replaceRegistration(store,registrationIds(state),null);
 assert.equal(state,null);
 assert.deepEqual(removed,[id,lease]);
 assert.throws(()=>registrationIds('bad-id'));
});

test('a failed secure write retires only the new device',async()=>{
 const removed=[];
 await assert.rejects(replaceRegistration({
  save:async()=>{throw Error('storage unavailable')},
  remove:async old=>removed.push(old)
 },[id],lease),/storage unavailable/);
 assert.deepEqual(removed,[lease]);
});
