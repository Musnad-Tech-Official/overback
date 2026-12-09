import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeDisplayName,readOwnProfile,saveOwnProfile} from '../apps/mobile/src/lib/customer-profile.ts';
const id='profile-user';
function mock({user={id,email_confirmed_at:'confirmed',is_anonymous:false},existing=null,fail=false}={}){
 const calls=[];
 const chain={
  select(v){calls.push(['select',v]);return this;},
  eq(k,v){calls.push(['eq',k,v]);return this;},
  abortSignal(signal){calls.push(['abortSignal',signal]);return this;},
  async maybeSingle(){return {data:existing,error:null};},
  insert(v){calls.push(['insert',v]);return this;},
  update(v){calls.push(['update',v]);return this;},
  async single(){const write=calls.find(c=>c[0]==='insert'||c[0]==='update');return {data:fail?null:{display_name:write[1].display_name},error:fail?{message:'denied'}:null};}
 };
 return {calls,client:{auth:{getUser:async()=>({data:{user},error:null})},from(name){calls.push(['from',name]);return chain;}}};
}
test('display name normalization',()=>{assert.equal(normalizeDisplayName('  اسم العميل  '),'اسم العميل');assert.equal(normalizeDisplayName(' '),null);assert.equal(normalizeDisplayName('x'.repeat(101)),null);assert.equal(normalizeDisplayName('bad\nname'),null);});
test('unverified or changed identity never queries profiles',async()=>{for(const user of [null,{id:'different',email_confirmed_at:'yes'},{id,is_anonymous:true,email_confirmed_at:'yes'},{id}]){const m=mock({user});await assert.rejects(readOwnProfile(m.client,id));await assert.rejects(saveOwnProfile(m.client,id,'Name'));assert.equal(m.calls.length,0);}});
test('read uses verified own id',async()=>{const m=mock({existing:{display_name:'Name'}});assert.equal(await readOwnProfile(m.client,id),'Name');assert.deepEqual(m.calls.at(-1),['eq','user_id',id]);});
test('new profile inserts only allowed columns',async()=>{const m=mock();assert.equal(await saveOwnProfile(m.client,id,' Name '),'Name');assert.deepEqual(m.calls.find(c=>c[0]==='insert'),['insert',{user_id:id,display_name:'Name'}]);});
test('existing profile updates only display name',async()=>{const m=mock({existing:{user_id:id}});assert.equal(await saveOwnProfile(m.client,id,'Name'),'Name');assert.deepEqual(m.calls.find(c=>c[0]==='update'),['update',{display_name:'Name'}]);});
test('write failure is not reported as saved',async()=>{const m=mock({fail:true});await assert.rejects(saveOwnProfile(m.client,id,'Name'));});

test('verified phone-only customer can read and save profile',async()=>{const m=mock({user:{id,phone_confirmed_at:'yes',is_anonymous:false}});assert.equal(await saveOwnProfile(m.client,id,'Name'),'Name');assert.deepEqual(m.calls.find(c=>c[0]==='insert'),['insert',{user_id:id,display_name:'Name'}])});

test('profile reads consume query cancellation signal and aborted reads do not query records',async()=>{const m=mock({existing:{display_name:'Name'}}),c=new AbortController();assert.equal(await readOwnProfile(m.client,id,c.signal),'Name');assert.deepEqual(m.calls.at(-1),['abortSignal',c.signal]);const stopped=mock();c.abort();await assert.rejects(readOwnProfile(stopped.client,id,c.signal));assert.equal(stopped.calls.length,0)});
