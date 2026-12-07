import test from 'node:test';
import assert from 'node:assert/strict';
import {navigationGroups,commandDestinations} from '../apps/dashboard/src/lib/admin-navigation.ts';
const blank={owner:false,catalog:false,inventory:false,orders:false,payments:false,courier:false};
const f={returns:true,reports:true,support:true,reviews:true,promotions:true,alerts:true,plans:true,reconciliation:true,supplierSettlements:true,manualOrders:true,failedRefunds:true,bulkPrices:true,catalogTransfer:true};
const paths=(p,features)=>commandDestinations(navigationGroups(p,features)).map(x=>x.href);
test('enabled modules are discoverable for owner, disabled modules stay out of navigation',()=>{const p={...blank,owner:true,catalog:true,inventory:true,orders:true,payments:true};for(const path of ['/reports','/returns','/support','/reviews','/promotions','/inventory/alerts','/inventory/purchase-plans','/payments/suppliers']){assert.ok(paths(p,f).includes(path));assert.ok(!paths(p,{}).includes(path));}});
test('sales, inventory and accountant menu links remain role scoped',()=>{for(const p of [{...blank,orders:true},{...blank,inventory:true},{...blank,payments:true}]){assert.ok(paths(p,f).includes('/returns'));assert.ok(!paths(p,f).includes('/support'));assert.ok(!paths(p,f).includes('/staff'));}assert.ok(paths({...blank,payments:true},f).includes('/reports'));assert.ok(!paths({...blank,orders:true},f).includes('/reports'));});
