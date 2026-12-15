import assert from 'node:assert/strict';
import {barcodeLabel} from '../apps/dashboard/src/lib/barcode-label.ts';
const a=barcodeLabel('ABC');
assert.deepEqual(a.codes,[104,33,34,35,1,106]);
assert.equal(a.modules,10+11*5+13+10);
assert.deepEqual(a.bars.slice(0,3),[{x:10,width:2},{x:13,width:1},{x:16,width:1}]);
assert.equal(a.bars.at(-1).x+a.bars.at(-1).width,a.modules-10);
assert.deepEqual(barcodeLabel('A').codes,[104,33,34,106]);
assert.deepEqual(barcodeLabel('a_01').codes.slice(1,5),[65,63,16,17]);
assert.equal(barcodeLabel('000123').value,'000123');
assert.equal(barcodeLabel('a'.repeat(41)),null);
assert.equal(barcodeLabel(''),null);
assert.equal(barcodeLabel('ABC /'),null);
assert.equal(barcodeLabel('منتج'),null);
for(const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-'){const s=barcodeLabel(c);assert.equal(s.modules,66);assert.ok(s.bars.every(b=>b.width>=1&&b.width<=4));}
console.log('Code 128 B label contract passed.');
