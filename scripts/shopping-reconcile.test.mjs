import test from 'node:test';import assert from 'node:assert/strict';
import {mergeGuestShopping,rebaseShopping} from '../apps/mobile/src/lib/shopping-reconcile.ts';
import {shoppingWriteSchema,shoppingOutboxSchema} from '../packages/validation/index.ts';
const a='88000000-0000-4000-8000-000000000031',b='88000000-0000-4000-8000-000000000032',c='88000000-0000-4000-8000-000000000033';
const state=(cart=[],favorites=[])=>({cart:cart.map(([variantId,quantity])=>({variantId,quantity})),favorites});
test('guest import idempotent, preserve account quantity and unique favorites',()=>{const guest=state([[a,2],[b,3]],[a,b]);const account=state([[a,5]],[a]);const first=mergeGuestShopping(account,guest);assert.deepEqual(first.data,state([[a,5],[b,3]],[a,b]));assert.deepEqual(mergeGuestShopping(first.data,guest).data,first.data);});
test('disjoint device changes survive; same-line conflicts require resolution',()=>{const base=state([[a,2]],[a]);const local=state([[a,3]],[a,b]);const remote=state([[a,2],[c,1]],[]);assert.deepEqual(rebaseShopping(base,local,remote),{data:state([[a,3],[c,1]],[b]),conflicts:[],overflow:false});const collision=rebaseShopping(base,local,state([[a,4]],[a]));assert.deepEqual(collision.conflicts,[a]);assert.equal(collision.data.cart[0].quantity,4);});
test('strict save contract excludes extra fields, invalid quantities and duplicate normalized UUIDs',()=>{const valid={expected:null,operation:c,cart:[{variantId:a,quantity:2}],favorites:[a]};assert.equal(shoppingWriteSchema.safeParse(valid).success,true);for(const patch of [{cart:[{variantId:a,quantity:100}]},{cart:[{variantId:a,quantity:1,price:1}]},{favorites:[a,a.toUpperCase()]},{expected:c},{userId:b}])assert.equal(shoppingWriteSchema.safeParse({...valid,...patch}).success,false)});

test('guest acknowledgement snapshot survives durable outbox and cannot contain arbitrary fields',()=>{const snapshot=state([[a,2]],[a]),remaining=state([],[]),base={revision:null,...state([],[])},write={expected:null,operation:c,...snapshot};const pending={userId:b,base,write,guestImport:{snapshot,remaining}};assert.equal(shoppingOutboxSchema.safeParse(pending).success,true);assert.equal(shoppingOutboxSchema.safeParse({...pending,guestImport:{snapshot:{...snapshot,price:1},remaining}}).success,false);assert.equal(shoppingOutboxSchema.safeParse({...pending,base:{...base,revision:a}}).success,false);});

import {shoppingConflict,prepareShoppingMerge} from '../apps/mobile/src/lib/shopping-reconcile.ts';
const old={revision:null,...state([[a,1]],[a,b])};
const pending={userId:b,base:old,write:{operation:c,expected:null,...state([[a,2]],[a,b])}};
const latest={revision:a,...state([[a,1],[c,3]],[a])};
test('merge preserves another device’s edits and uses the reviewed server revision exactly once',()=>{
 const merged=prepareShoppingMerge(pending,pending,latest,latest,b);
 assert.equal(shoppingOutboxSchema.safeParse(merged).success,true);
 assert.deepEqual(merged.write,{operation:b,expected:a,...state([[a,2],[c,3]],[a])});
 assert.equal(shoppingConflict(merged,latest),null);
 assert.equal(shoppingConflict(merged,{...latest,revision:b}),null);
 assert.deepEqual(latest.cart[0],{variantId:a,quantity:1});
});
test('an expired review cannot overwrite a different operation, account or remote revision',()=>{
 for(const stored of [null,{...pending,userId:a},{...pending,write:{...pending.write,operation:a}}]){
  assert.throws(()=>prepareShoppingMerge(pending,stored,latest,latest,b));
 }
 assert.throws(()=>prepareShoppingMerge(pending,pending,latest,{...latest,revision:null},b));
 for(const op of [c,a])assert.throws(()=>prepareShoppingMerge(pending,pending,latest,latest,op));
});
test('conflicting quantity, deletion, guest import and over-capacity results require review',()=>{
 for(const cart of [[],[{variantId:a,quantity:9}]]){
  const remote={...latest,cart};
  assert.equal(shoppingConflict(pending,remote).kind,'quantity');
  assert.throws(()=>prepareShoppingMerge(pending,pending,remote,remote,b));
 }
 const guest={...pending,guestImport:{snapshot:state([[a,2]]),remaining:state()}};
 assert.equal(shoppingConflict(guest,latest).kind,'guest');
 assert.throws(()=>prepareShoppingMerge(guest,guest,latest,latest,b));
 const ids=Array.from({length:100},(_,i)=>'77000000-0000-4000-8000-'+String(i).padStart(12,'0'));
 const extra={...pending,write:{...pending.write,...state([[a,1],[b,1]],[a,b,c])}};
 for(const remote of [
  {revision:a,...state([[a,1],...ids.slice(0,29).map(id=>[id,1])],[a,b])},
  {revision:a,...state([[a,1]],ids)}
 ]){
  assert.equal(shoppingConflict(extra,remote).kind,'capacity');
  assert.throws(()=>prepareShoppingMerge(extra,extra,remote,remote,b));
 }
});
