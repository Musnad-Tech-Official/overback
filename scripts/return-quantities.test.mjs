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

import {failedPrepaidRefundRowSchema,ownFailedRefundSchema} from '../packages/validation/index.ts';
const refund={order_id:a,currency_code:'SAR',status:'pending'};
const queue={...refund,account_id:b,account_label:'QA',created_at:'2026-12-17T00:00:00Z',reference:null};
test('staff and buyer read the exact subledger refund without floating point conversion',()=>{
 for(const [value,expected] of [
  ['104.000000','104.00'],['0.010000','0.01'],['12.340','12.34'],['12.5','12.5'],
  ['90071992547409931234.120000','90071992547409931234.12'],['104','104']
 ]){
  assert.equal(failedPrepaidRefundRowSchema.parse({...queue,amount:value}).amount,expected);
  assert.equal(ownFailedRefundSchema.parse({...refund,amount:value}).amount,expected);
 }
});
test('prepaid refund readers reject excess fractional value without rounding or accepting staff fields',()=>{
 for(const amount of ['1.001000','0.000001','10.990001','104.0000000','0.000000','-1.000000','2e2',104]){
  assert.equal(failedPrepaidRefundRowSchema.safeParse({...queue,amount}).success,false);
  assert.equal(ownFailedRefundSchema.safeParse({...refund,amount}).success,false);
 }
 assert.equal(ownFailedRefundSchema.safeParse({...queue,amount:'104.000000'}).success,false);
});
