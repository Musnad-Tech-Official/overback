import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveStaffAccess,isStaffRole,staffRoleLabels} from '../apps/dashboard/src/lib/staff-access.ts';

const user={id:'fixture-user',email:'staff@example.invalid',email_confirmed_at:'2026-12-05T00:00:00Z',is_anonymous:false,user_metadata:{role:'owner'}};
function fake({identity=user,authError=null,membership=null,membershipError=null,throws=false}={}){
 const calls=[];
 const q={select(value){calls.push(['select',value]);return this;},eq(key,value){calls.push(['eq',key,value]);return this;},async maybeSingle(){if(throws)throw Error('query failure');return {data:membership,error:membershipError};}};
 return {calls,client:{auth:{getUser:async()=>({data:{user:identity},error:authError})},from(name){calls.push(['from',name]);return q;}}};
}
test('signed-out user cannot query staff rows',async()=>{const f=fake({identity:null});assert.deepEqual(await resolveStaffAccess(f.client),{kind:'signed-out'});assert.equal(f.calls.length,0);});
test('unconfirmed, anonymous and errored identities cannot query staff rows',async()=>{
 for(const opts of [{identity:{...user,email_confirmed_at:null}},{identity:{...user,is_anonymous:true}},{identity:{...user,email:null}},{authError:{message:'invalid'}}]){
  const f=fake(opts);assert.deepEqual(await resolveStaffAccess(f.client),{kind:'denied'});assert.equal(f.calls.length,0);
 }
});
test('customer metadata never grants staff access',async()=>{const f=fake();assert.deepEqual(await resolveStaffAccess(f.client),{kind:'denied'});});
test('all eight recognized active staff roles work and query only own active membership',async()=>{
 for(const role of Object.keys(staffRoleLabels)){
  const f=fake({membership:{role,active:true}});assert.deepEqual(await resolveStaffAccess(f.client),{kind:'allowed',userId:user.id,role});assert.deepEqual(f.calls,[['from','staff_memberships'],['select','role,active'],['eq','user_id',user.id],['eq','active',true]]);
 }
});
test('inactive and invalid membership, even if returned by a faulty query, fail closed',async()=>{
 for(const membership of [{role:'owner',active:false},{role:'unknown',active:true},{role:'__proto__',active:true},{role:'owner',active:1}]){
  assert.deepEqual(await resolveStaffAccess(fake({membership}).client),{kind:'denied'});
 }
 assert.equal(isStaffRole('toString'),false);
});
test('database errors and exceptions fail closed',async()=>{
 for(const opts of [{membership:{role:'owner',active:true},membershipError:{message:'db error'}},{throws:true}]){
  assert.deepEqual(await resolveStaffAccess(fake(opts).client),{kind:'denied'});
 }
});
