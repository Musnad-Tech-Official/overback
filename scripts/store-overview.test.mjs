import test from 'node:test';
import assert from 'node:assert/strict';
import {loadStoreOverview, parseOverview, formatDecimal} from '../apps/dashboard/src/lib/store-overview.ts';

const from='2027-01-01', to='2027-01-02';
const report={from,to,rows:[{currency_code:'SAR',status:'delivered',payment_method:'manual_transfer',gross_order_value:'1.50',order_count:'1'}]};
const row={day:to,currency_code:'SAR',delivered_gross:'1.50'};
const parse=trend=>parseOverview({report,trend},from,to);

test('one request includes the selected period and the last seven days across year end',async()=>{
  let calls=0;
  const {summary,charts}=await loadStoreOverview({rpc(name,args){
    calls++;
    assert.equal(name,'overback_store_overview');
    assert.deepEqual(args,{p_from:from,p_to:to});
    return {data:{report,trend:[row,{...row,day:'2026-12-27',delivered_gross:'3'}]}};
  }},from,to);
  assert.equal(calls,1);
  assert.equal(summary[0].deliveredGross,'1.50');
  assert.deepEqual(charts[0].points.map(p=>p.value),['3','0','0','0','0','0','1.50']);
  assert.equal(charts[0].points[6].y,56);
});

test('no currency mixing or floating point conversion of displayed values',()=>{
  const amount='999999999999999999999999.99';
  const {charts}=parse([row,{...row,currency_code:'USD',delivered_gross:amount},
    {...row,currency_code:'YER',delivered_gross:'0'}]);
  assert.deepEqual(charts.map(c=>c.maximum),['1.50',amount,'0']);
  assert.equal(charts[1].points[6].value,amount);
  assert.ok(charts[2].points.every(p=>p.y===92));
  assert.ok(formatDecimal(amount).endsWith('٫٩٩'));
  assert.deepEqual(parse([]).charts,[]);
});

test('reject mismatched ranges, duplicate rows, outside dates and invalid amounts',()=>{
  assert.throws(()=>parseOverview({report,trend:[]},from,from));
  assert.throws(()=>parse([row,row]));
  assert.throws(()=>parse([{...row,day:'2026-12-26'}]));
  for(const v of ['-1','1.001',1.01,'1e2'])assert.throws(()=>parse([{...row,delivered_gross:v}]));
});

test('only a missing endpoint may use the legacy period report without fabricating a chart',async()=>{
  const calls=[];
  const fallback=await loadStoreOverview({rpc(name){
    calls.push(name);
    return name==='overback_store_overview'?{error:{code:'PGRST202'}}:{data:report};
  }},from,to);
  assert.equal(fallback.charts,null);
  assert.equal(fallback.summary[0].deliveredGross,'1.50');
  assert.deepEqual(calls,['overback_store_overview','overback_order_operations_report']);
  const denied=[];
  await assert.rejects(loadStoreOverview({rpc(name){denied.push(name);return {error:{code:'42501'}}}},from,to));
  assert.deepEqual(denied,['overback_store_overview']);
});
