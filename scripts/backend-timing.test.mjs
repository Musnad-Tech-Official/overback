import {test} from 'node:test';
import assert from 'node:assert/strict';
import {timedBackendFetch} from '../apps/dashboard/src/lib/backend-timing.ts';
test('diagnostic reports only category, method, status and duration',async()=>{
 const logs=[];const request=new Request('https://example.invalid/rest/v1/rpc/private_name?token=secret',{method:'POST',headers:{Authorization:'Bearer sensitive'},body:'private'});
 const response=new Response('response',{status:200});
 const wrapped=timedBackendFetch(async(input,init)=>{assert.equal(input,request);assert.equal(init,undefined);return response},e=>logs.push(e));
 assert.equal(await wrapped(request),response);
 assert.equal(logs.length,1);assert.deepEqual(Object.keys(logs[0]).sort(),['kind','method','ms','status']);assert.equal(logs[0].kind,'rpc');assert.equal(logs[0].method,'POST');assert.equal(logs[0].status,200);assert.ok(logs[0].ms>=0);
 assert.ok(!JSON.stringify(logs).includes('secret'));assert.ok(!JSON.stringify(logs).includes('private'));
});
test('failure is not swallowed and logger cannot break a response',async()=>{
 const error=Error('network');const logs=[];await assert.rejects(timedBackendFetch(async()=>{throw error},e=>logs.push(e))('https://example.invalid/auth/v1/user'),e=>e===error);
 assert.equal(logs[0].kind,'auth');assert.equal(logs[0].status,null);
 const response=new Response(null,{status:204});assert.equal(await timedBackendFetch(async()=>response,()=>{throw Error('logger')})('https://example.invalid/rest/v1/catalog'),response);
});
