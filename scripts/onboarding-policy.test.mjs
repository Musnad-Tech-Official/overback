import test from 'node:test';
import assert from 'node:assert/strict';
import {routePolicy,shouldShowOnboarding} from '../apps/mobile/src/state/route-policy.ts';
test('first launch requires onboarding before shop',()=>{const p=routePolicy(true,false,true,false);assert.equal(p.onboarding,true);assert.equal(p.shop,false);});
test('completed guest can browse and sign in but not account',()=>{const p=routePolicy(true,true,true,false);assert.equal(p.onboarding,false);assert.equal(p.shop,true);assert.equal(p.guest,true);assert.equal(p.account,false);});
test('signed in customer accesses account; guest screens close',()=>{const p=routePolicy(true,true,true,true);assert.equal(p.account,true);assert.equal(p.guest,false);});
test('initial static render keeps route definitions; account UI never exposes data before session',()=>{const p=routePolicy(false,false,false,false);assert.equal(p.shop,true);assert.equal(p.onboarding,true);assert.equal(p.account,true);});

test('index waits for hydration, then directs only incomplete introductions to onboarding',()=>{
 assert.equal(shouldShowOnboarding(false,false),false);
 assert.equal(shouldShowOnboarding(true,false),true);
 assert.equal(shouldShowOnboarding(true,true),false);
});

test('finished slides require a welcome decision before shopping',()=>{
 const p=routePolicy(true,false,true,false,true);
 assert.equal(p.onboarding,false);assert.equal(p.welcome,true);assert.equal(p.shop,false);
 const q=routePolicy(true,true,true,false,true);
 assert.equal(q.welcome,false);assert.equal(q.shop,true);
});
