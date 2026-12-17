import test from 'node:test';import assert from 'node:assert/strict';
import {canManageInventory,parseSupplier,parseReceipt,parseCount,receiptLookupParams,receiptNamePattern,receiptDateRange} from '../apps/dashboard/src/lib/inventory-admin.ts';
const id='12345678-1234-4234-8234-123456789abc';
const form=values=>{const f=new FormData();for(const [k,v] of Object.entries(values)){for(const item of Array.isArray(v)?v:[v])f.append(k,item);}return f;};
test('inventory roles restricted',()=>{for(const r of ['owner','admin','inventory'])assert.equal(canManageInventory(r),true);for(const r of ['accountant','courier','customer'])assert.equal(canManageInventory(r),false)});
test('supplier validation rejects arbitrary ID and allows explicit disabled state',()=>{assert.equal(parseSupplier(form({id:'bad',name_ar:'test',active:'true'})),null);assert.equal(parseSupplier(form({name_ar:'test',active:'false'})).values.active,false)});
const base={request_id:id,supplier_id:id,supplier_reference:'QA',variant_id:[id,id],lot_code:['A','B'],quantity:['10','5'],unit_cost_yer:['100.0001','160'],expires_on:['','2027-02-28']};
test('receipt preserves precise strings and multiple lines',()=>{const r=parseReceipt(form(base));assert.equal(r.payload.lines.length,2);assert.equal(r.payload.lines[0].unit_cost_yer,'100.0001');assert.equal(r.payload.lines[0].expires_on,null)});
test('invalid or duplicate receipt lines denied',()=>{for(const change of [{quantity:['0','5']},{lot_code:['A','A']},{unit_cost_yer:['1e4','100']},{expires_on:['','2027-02-30']},{quantity:['1']}])assert.equal(parseReceipt(form({...base,...change})),null)});
test('damage only decreases and stocktake requires reason',()=>{const f={request_id:id,lot_id:id,operation:'damage',expected_quantity:'10',counted_quantity:'8',reason:'QA'};assert.equal(parseCount(form(f)).payload.counted_quantity,'8');assert.equal(parseCount(form({...f,counted_quantity:'12'})),null);assert.equal(parseCount(form({...f,reason:''})),null)});

test('shared inventory validation preserves bounds',()=>{assert.equal(parseReceipt(form({...base,quantity:['1000001','5']})),null);assert.equal(parseReceipt(form({...base,unit_cost_yer:['0.0000','1']})),null);assert.equal(parseCount(form({request_id:id,lot_id:id,operation:'stocktake',expected_quantity:'1000000001',counted_quantity:'1',reason:'QA'})),null);});

test('receipt search validates mode, exact codes and page',()=>{
 const parse=s=>receiptLookupParams(new URLSearchParams(s));
 assert.deepEqual(parse('kind=variant&field=barcode&q=00123&page=0'),{kind:'variant',field:'barcode',term:'00123',page:0});
 assert.deepEqual(parse('kind=supplier&field=name&page=12'),{kind:'supplier',field:'name',term:'',page:12});
 for(const s of ['kind=supplier&field=sku&q=A&page=0','kind=variant&field=sku&page=0','kind=variant&field=sku&q=a.b&page=0','kind=variant&field=name&q=*&page=0','kind=variant&field=product&page=-1','kind=variant&field=product&page=10001'])assert.equal(parse(s),null);
 assert.equal(receiptNamePattern('A%_\\B'),'%A\\%\\_\\\\B%');
});

import {displayDecimal} from '../apps/dashboard/src/lib/display-decimal.ts';
test('display decimals preserves exact values without trailing zeros',()=>{assert.equal(displayDecimal('999600.000000'),'999,600');assert.equal(displayDecimal('-9007199254740993.000001'),'-9,007,199,254,740,993.000001');assert.equal(displayDecimal('0.0100'),'0.01');assert.equal(displayDecimal(null),'—')});
test('receipt dates are validated and inclusive in Aden',()=>{assert.deepEqual(receiptDateRange('2026-12-14','2026-12-14'),{start:'2026-12-13T21:00:00.000Z',end:'2026-12-14T21:00:00.000Z'});assert.equal(receiptDateRange('2026-02-30',''),null);assert.equal(receiptDateRange('2026-12-15','2026-12-14'),null);assert.deepEqual(receiptDateRange('',''),{start:null,end:null})});

import { balanceSnapshot, loadInventoryAvailability } from '../apps/dashboard/src/lib/inventory-availability.ts';

test('inventory badges, totals and value follow the same read when stock changes', async () => {
  const row = {variant_id:id, quantity:2, stock_value_yer:'12.3000', updated_at:'2026-12-01'};
  const current = {variant_id:id, physical:'0', reserved:'0', available:'0', expired:'0', stock_value_yer:'0.0000'};
  const client = {rpc:async () => ({data:[current]})};
  const snapshot = (await loadInventoryAvailability(client,[id])).get(id);
  assert.deepEqual(balanceSnapshot(row,snapshot),{
    quantity:'0',value:'0.0000',updatedAt:'',depleted:true,saleable:false
  });
  const restocked = balanceSnapshot({...row,quantity:0},{...current,physical:'2',available:'1'});
  assert.equal(restocked.depleted,false);
  assert.equal(restocked.saleable,true);
  assert.equal(balanceSnapshot(row).saleable,null);
  assert.equal(balanceSnapshot(row).updatedAt,row.updated_at);
  assert.equal(balanceSnapshot({quantity:null}).depleted,false);
  for(const data of [[],[current,current],[{...current,available:'-1'}],[{...current,variant_id:'other'}]]) {
    await assert.rejects(loadInventoryAvailability({rpc:async()=>({data})},[id]));
  }
});
