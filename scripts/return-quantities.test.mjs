import test from 'node:test';
import assert from 'node:assert/strict';
import {parseReturnQuantities} from '../apps/dashboard/src/lib/return-quantities.ts';
const a='12345678-1234-4234-8234-123456789abc';
const b='12345678-1234-4234-8234-123456789def';
function form(entries){const f=new FormData();for(const [k,v] of entries)f.append(k,v);return f;}
test('partial return accepts actual quantities and skips zero and unrelated fields',()=>{
  assert.deepEqual(parseReturnQuantities(form([['variant:'+a,'12'],['variant:'+b,'0'],['note','reason']]),'variant:','variant_id'),[{variant_id:a,quantity:12}]);
  for(const n of ['1','99']) assert.deepEqual(parseReturnQuantities(form([['variant:'+a,n]]),'variant:','variant_id'),[{variant_id:a,quantity:Number(n)}]);
});
test('inspection accepts all damaged (zero restock) and mixed lots',()=>{
  assert.deepEqual(parseReturnQuantities(form([['lot:'+a,'0']]),'lot:','lot_id'),[]);
  assert.deepEqual(parseReturnQuantities(form([['lot:'+a,'1'],['lot:'+b,'2']]),'lot:','lot_id'),[{lot_id:a,quantity:1},{lot_id:b,quantity:2}]);
});
test('invalid values, ids and duplicate fields cannot reach the RPC',()=>{
  for(const n of ['','-1','1.5','1e1','100',' 1','1 ','\\d']) assert.throws(()=>parseReturnQuantities(form([['variant:'+a,n]]),'variant:','variant_id'));
  assert.throws(()=>parseReturnQuantities(form([['variant:bad','1']]),'variant:','variant_id'));
  assert.throws(()=>parseReturnQuantities(form([['variant:'+a,'1'],['variant:'+a.toUpperCase(),'2']]),'variant:','variant_id'));
  assert.throws(()=>parseReturnQuantities(form([['lot:'+a,new Blob(['1'])]]),'lot:','lot_id'));
});

import {returnFailure,returnFailureMessage} from '../apps/dashboard/src/lib/return-feedback.ts';
test('prepaid refunds distinguish ineligible shipments, changed operations and duplicate payout references',()=>{
 for(const [code,result] of [
  ['prepaid_cancellation_not_allowed','cancellation-unavailable'],
  ['allocation_unavailable','cancellation-unavailable'],
  ['prepaid_cancellation_conflict','operation-conflict'],
  ['return_refund_conflict','operation-conflict'],
  ['invalid_return_refund','check-input'],
  ['return_original_account_required','account-unavailable'],
  ['refund_reference_already_used','reference-used']
 ]){
  assert.equal(returnFailure({message:code}),result);
  assert.notEqual(returnFailureMessage(result),returnFailureMessage('failed'));
 }
});
test('old success query and arbitrary errors never produce financial confirmation or disclose raw text',()=>{
 const generic=returnFailureMessage('failed');
 for(const value of ['saved','cancelled','__proto__','constructor','private ledger exception']){
  assert.equal(returnFailureMessage(value),generic);
  assert.equal(returnFailure({message:value}),'failed');
 }
});
