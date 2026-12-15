import test from 'node:test';
import assert from 'node:assert/strict';
import {readStaffDirectory,changeStaffMembership} from '../apps/dashboard/src/lib/staff-management.ts';
const identity={id:'owner-test',email:'owner@example.invalid',email_confirmed_at:'2026-12-05',is_anonymous:false};
function fake(role='owner',response={data:{changed:true},error:null}){
 const calls=[];
 const query={select(){return this},eq(){return this},async maybeSingle(){return {data:role?{role,active:true}:null,error:null}}};
 return {calls,client:{auth:{getUser:async()=>({data:{user:identity},error:null})},from:()=>query,rpc:async(...args)=>{calls.push(args);return response}}};
}
test('non-owner cannot invoke privileged RPC',async()=>{for(const role of ['admin','sales',null]){const f=fake(role);assert.equal(await readStaffDirectory(f.client),null);assert.equal(await changeStaffMembership(f.client,'test@example.invalid','sales',true),'denied');assert.equal(f.calls.length,0);}});
test('owner cannot grant owner or pass invalid input',async()=>{const f=fake();for(const [email,role,active] of [['bad','sales',true],['test@example.invalid','owner',true],['test@example.invalid','sales','false']])assert.equal(await changeStaffMembership(f.client,email,role,active),'invalid');assert.equal(f.calls.length,0);});
test('owner submits only explicit allowlisted fields',async()=>{const f=fake();assert.equal(await changeStaffMembership(f.client,' test@example.invalid ','inventory',false),'saved');assert.deepEqual(f.calls,[['overback_staff_manage',{p_action:'set',p_email:'test@example.invalid',p_role:'inventory',p_active:false}]]);});
test('RPC failures and malformed response fail closed',async()=>{for(const [response,expected] of [[{error:{code:'42501'}},'denied'],[{error:{code:'22023'}},'invalid-target'],[{error:{code:'other'}},'failed'],[{data:{changed:'yes'}},'failed'],[{data:{changed:false}},'unchanged']])assert.equal(await changeStaffMembership(fake('owner',response).client,'test@example.invalid','sales',true),expected);});
test('directory permits only correctly typed RPC response',async()=>{const data={members:[{user_id:'u',email:'test@example.invalid',role:'owner',active:true,created_at:'2026-12-05'}],audit:[]};assert.deepEqual(await readStaffDirectory(fake('owner',{data,error:null}).client),data);assert.equal(await readStaffDirectory(fake('owner',{data:{members:[{}],audit:[]},error:null}).client),null);});
