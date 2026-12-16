import test from 'node:test';
import assert from 'node:assert/strict';
import {navigationGroups,commandDestinations,mobileDestinations,workspaceDestinations,navigationPermissions,matchesDestination,selectedNavigationChild,selectedMobileDestination} from '../apps/dashboard/src/lib/admin-navigation.ts';
const blank={owner:false,catalog:false,inventory:false,orders:false,payments:false,courier:false};
const f={returns:true,reports:true,support:true,reviews:true,promotions:true,alerts:true,plans:true,reconciliation:true,supplierSettlements:true,manualOrders:true,failedRefunds:true,bulkPrices:true,catalogTransfer:true};
const paths=(p,features)=>commandDestinations(navigationGroups(p,features)).map(x=>x.href);
test('enabled modules are discoverable for owner, disabled modules stay out of navigation',()=>{const p={...blank,owner:true,catalog:true,inventory:true,orders:true,payments:true};for(const path of ['/reports','/returns','/support','/reviews','/promotions','/inventory/alerts','/inventory/purchase-plans','/payments/suppliers']){assert.ok(paths(p,f).includes(path));assert.ok(!paths(p,{}).includes(path));}});
test('sales, inventory and accountant menu links remain role scoped',()=>{for(const p of [{...blank,orders:true},{...blank,inventory:true},{...blank,payments:true}]){assert.ok(paths(p,f).includes('/returns'));assert.ok(!paths(p,f).includes('/support'));assert.ok(!paths(p,f).includes('/staff'));}assert.ok(paths({...blank,payments:true},f).includes('/reports'));assert.ok(!paths({...blank,orders:true},f).includes('/reports'));});

test('store settings have their own role-scoped navigation and unique search destinations',()=>{
 const settings=['regions','currencies','rates','delivery'].map(id=>'/catalog?section='+id);
 for(const role of [{...blank,owner:true},{...blank,catalog:true}]){
  const groups=navigationGroups(role,f),items=groups.flatMap(g=>g.items);
  const setting=items.find(i=>i.area==='settings'),catalog=items.find(i=>i.area==='catalog');
  assert.ok(setting);assert.deepEqual(setting.children.map(i=>i.href),settings);
  assert.ok(catalog);assert.ok(!catalog.children.some(i=>settings.includes(i.href)));
  const all=commandDestinations(groups).map(i=>i.href);for(const path of settings)assert.equal(all.filter(h=>h===path).length,1);
 }
 for(const role of [{...blank,inventory:true},{...blank,orders:true},{...blank,payments:true},{...blank,courier:true}])assert.ok(settings.every(h=>!paths(role,f).includes(h)));
});

test('owner mobile navigation prioritizes inventory while staff remains available in sidebar',()=>{const groups=navigationGroups({...blank,owner:true,catalog:true,inventory:true,orders:true,payments:true},f);assert.deepEqual(mobileDestinations(groups,'home').map(i=>i.area),['home','orders','catalog','inventory']);assert.ok(commandDestinations(groups).some(i=>i.href==='/staff'));});

// Secondary workflows must be reachable from the same role-scoped navigation and search.
test('content and owner-only secondary workflows are discoverable only when enabled',()=>{
 const enabled={...f,homeSections:true,storeInformation:true,staffApplications:true,accountRequests:true};
 const owner={...blank,owner:true,catalog:true,inventory:true,orders:true,payments:true};
 const admin={...blank,catalog:true,inventory:true,orders:true,payments:true};
 for(const route of ['/content/sections','/content/information','/staff/applications','/account-requests']){assert.ok(paths(owner,enabled).includes(route));assert.ok(!paths(owner,{}).includes(route));}
 for(const route of ['/content/sections','/content/information']){assert.ok(paths(admin,enabled).includes(route));assert.ok(!paths({...blank,content:true},enabled).includes(route));}
 for(const route of ['/staff/applications','/account-requests'])assert.ok(!paths(admin,enabled).includes(route));
});

test('workspace and sidebar share labels, targets, and feature visibility',()=>{
 const enabled={...f,homeSections:true,storeInformation:true};
 const owner={...blank,owner:true,catalog:true,inventory:true,orders:true,payments:true};
 const items=navigationGroups(owner,enabled).flatMap(g=>g.items);
 for(const area of ['inventory','payments','content']){
  const local=workspaceDestinations(area,enabled);
  const children=items.find(i=>i.area===area).children;
  for(const item of local.filter(i=>!i.root&&!i.related)){
   assert.deepEqual(children.find(c=>c.href===item.href),{label:item.label,href:item.href,group:item.group});
  }
  assert.equal(new Set(local.map(i=>i.key)).size,local.length);
  assert.ok(workspaceDestinations(area,{}).every(i=>!i.feature));
 }
 assert.equal(workspaceDestinations('payments',enabled).find(i=>i.key==='review').workspaceHref,'/payments?tab=review&status=submitted');
 assert.deepEqual(workspaceDestinations('content',enabled,false).map(i=>i.key),['banners']);
});
test('returns appear once in sidebar for owner and are accessible in related workspaces',()=>{
 const owner={...blank,owner:true};
 const all=navigationGroups(owner,f).flatMap(g=>g.items.flatMap(i=>i.children??[]));
 assert.equal(all.filter(i=>i.href==='/returns').length,1);
 for(const area of ['inventory','payments'])assert.ok(workspaceDestinations(area,f).some(i=>i.href==='/returns'));
});

test('default and normalized section routes select exactly their child',()=>{
 const p={...blank,owner:true,catalog:true,inventory:true,orders:true,payments:true};
 const items=navigationGroups(p,f).flatMap(g=>g.items);
 const catalog=items.find(i=>i.area==='catalog'),inventory=items.find(i=>i.area==='inventory');
 assert.equal(selectedNavigationChild(catalog,'/catalog',new URLSearchParams(),'products').href,'/catalog?section=products');
 assert.equal(selectedNavigationChild(inventory,'/inventory',new URLSearchParams('tab=invalid'),'balances').href,'/inventory?tab=balances');
 assert.equal(selectedNavigationChild(inventory,'/inventory',new URLSearchParams('tab=suppliers&q=abc'),'suppliers').href,'/inventory?tab=suppliers');
 assert.equal(selectedNavigationChild(inventory,'/inventory/suppliers/123',new URLSearchParams(),'suppliers'),undefined);
 assert.ok(matchesDestination('/payments?tab=review','/payments',new URLSearchParams('tab=review&status=submitted')));
});
test('mobile tabs retain specific nested paths and never select a different workspace',()=>{
 const items=mobileDestinations(navigationGroups({...blank,orders:true},f),'orders');
 assert.equal(selectedMobileDestination(items,'orders','/orders/pos/receipt/123',new URLSearchParams()).href,'/orders/pos');
 assert.equal(selectedMobileDestination(items,'orders','/orders',new URLSearchParams('status=pending_confirmation')).href,'/orders');
 const ownerItems=mobileDestinations(navigationGroups({...blank,owner:true},f),'settings');
 assert.equal(selectedMobileDestination(ownerItems,'settings','/catalog',new URLSearchParams('section=regions'),'regions'),undefined);
 const stock=mobileDestinations(navigationGroups({...blank,inventory:true},f),'inventory');
 assert.equal(selectedMobileDestination(stock,'inventory','/inventory',new URLSearchParams('tab=suppliers'),'suppliers').href,'/inventory?tab=suppliers');
});

test('navigation permissions use stable role identifiers, independent of translated labels or caller hints',()=>{
 const full={...blank,catalog:true,inventory:true,orders:true,payments:true,support:false,content:false};
 assert.deepEqual(navigationPermissions('owner'),{...full,owner:true});
 assert.deepEqual(navigationPermissions('admin'),full);
 for(const [role,permission] of [['sales','orders'],['inventory','inventory'],['accountant','payments'],['courier','courier']]){
  assert.deepEqual(navigationPermissions(role),{...blank,[permission]:true,support:false,content:false});
 }
 assert.equal(navigationPermissions('support',{}).support,false);
 assert.equal(navigationPermissions('support',{specialists:true}).support,true);
 assert.equal(navigationPermissions('content',{specialists:true}).content,true);
 assert.ok(!paths(navigationPermissions('sales'),f).includes('/staff'));
 assert.ok(!paths(navigationPermissions('inventory'),f).includes('/payments/accounts'));
});
