import test from 'node:test';
import assert from 'node:assert/strict';
import {salesConfirmation,transferDecision} from '../apps/dashboard/src/lib/order-confirmation.ts';
import {loadOrders} from '../packages/api/index.ts';

test('reviewer needs a verified transfer, including when another signal disagrees',()=>{
  for(const state of ['submitted','rejected','awaiting_proof']){
    assert.equal(transferDecision(state,true).allowed,false);
  }
  assert.equal(transferDecision('verified',null).allowed,true);
});

test('sales receives a single decision and fails closed on unreadable results',async()=>{
  for(const [data,error,expected] of [
    [{overback_can_confirm:true},null,true],
    [{overback_can_confirm:false},null,false],
    [{overback_can_confirm:'true'},null,null],
    [null,null,null],
    [{overback_can_confirm:true},{message:'unavailable'},null]
  ]){
    const client={from(table){assert.equal(table,'customer_orders');return this},
      select(fields){assert.equal(fields,'overback_can_confirm');return this},
      eq(key,value){assert.deepEqual([key,value],['id','order']);return this},
      single(){return {data,error}}};
    const eligible=await salesConfirmation(client,'order');
    assert.equal(eligible,expected);
    const decision=transferDecision(undefined,eligible);
    assert.equal(decision.allowed,expected===true);
    if(expected===null)assert.match(decision.message,/تعذر/);
  }
});

test('ready queue filters in the database before pagination and keeps all pending separate',async()=>{
  for(const confirmable of [true,false]){
    const filters=[];
    const client={from(){return this},select(){return this},order(){return this},
      range(from,to){assert.deepEqual([from,to],[20,40]);return this},
      eq(k,v){filters.push([k,v]);return this},data:[]};
    await loadOrders(client,{page:1,confirmable,status:confirmable?undefined:'pending_confirmation'});
    assert.deepEqual(filters,[['status','pending_confirmation'],...(confirmable?[['overback_can_confirm',true]]:[])]);
  }
});
