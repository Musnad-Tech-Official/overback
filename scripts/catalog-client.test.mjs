import test from 'node:test';import assert from 'node:assert/strict';
import {formatCatalogPrice,normalizeCatalogSearch,stockLabel} from '../apps/mobile/src/lib/catalog.ts';
test('exact decimal text formatting does not perform floating point calculations',()=>{assert.equal(formatCatalogPrice('12500','YER'),'12,500 ر.ي');assert.equal(formatCatalogPrice('100000000000000000.01','USD'),'100,000,000,000,000,000.01 دولار');assert.equal(formatCatalogPrice('12.30','SAR'),'12.30 ر.س');assert.equal(formatCatalogPrice('1e5','YER'),'—');});
test('search normalizes wildcard input and bounds query size',()=>{assert.equal(normalizeCatalogSearch('  هاتف  %_  جديد  '),'هاتف جديد');assert.equal(normalizeCatalogSearch('x'.repeat(150)).length,100);});

test('stock indicator uses the database boolean and never assumes availability',()=>{assert.equal(stockLabel(true),'متوفر في المخزون');assert.equal(stockLabel(false),'نفد المخزون');assert.equal(stockLabel(undefined),'التوفر غير مؤكد');assert.equal(stockLabel('true'),'التوفر غير مؤكد');});
