import test from 'node:test';
import assert from 'node:assert/strict';
import {collectInventory} from './release-feature-inventory.mjs';

const snapshot={observedAt:'fixture',apps:{dashboard:{production:['OVERBACK_PRODUCT_LIFECYCLE_ENABLED','OVERBACK_STALE_ENABLED'],preview:[]},web:{production:[],preview:['EXPO_PUBLIC_OVERBACK_PRODUCT_LIFECYCLE_ENABLED']}}};
const policy={groups:[{area:'catalog',suffixes:['PRODUCT_LIFECYCLE_ENABLED'],roles:'staff',evidence:['example.sql'],acceptance:'verify'}]};
const files={
 'apps/dashboard/src/app/catalog/page.tsx':"const flag=process.env.OVERBACK_PRODUCT_LIFECYCLE_ENABLED;\nconst rpc='overback_catalog_example';\nconst secret='do-not-output-test-secret';",
 'apps/mobile/app/product.tsx':"const flag=process.env.EXPO_PUBLIC_OVERBACK_PRODUCT_LIFECYCLE_ENABLED;\nconst other=process.env.EXPO_PUBLIC_OTHER_ENABLED;",
 'supabase/migrations/20260101_example.sql':'CREATE OR REPLACE FUNCTION public.overback_catalog_example() RETURNS void AS $$ SELECT NULL $$ LANGUAGE SQL;',
 'supabase/proposals/example.sql':'CREATE FUNCTION public.overback_catalog_example() RETURNS void AS $$ SELECT NULL $$ LANGUAGE SQL;',
 'docs/ignored.md':'OVERBACK_NOT_RUNTIME_ENABLED'
};
test('records app-specific names, source lines, known policy and SQL candidates without source contents',()=>{
 const r=collectInventory(files,snapshot,policy);
 assert.deepEqual(r.summary,{flags:3,productionNamesAbsent:2,previewNamesAbsent:2,unclassified:1});
 const e=r.entries.find(e=>e.app==='dashboard');
 assert.deepEqual(e.references,[{path:'apps/dashboard/src/app/catalog/page.tsx',lines:[1]}]);
 assert.equal(e.policy.area,'catalog');
 assert.equal(e.rpcCandidates[0].definitionFiles.length,2);
 assert.equal(e.activationStatus,'not-approved-by-inventory');
 assert.deepEqual(r.configuredWithoutSource,[{app:'dashboard',target:'production',name:'OVERBACK_STALE_ENABLED'}]);
 assert.ok(!JSON.stringify(r).includes('do-not-output-test-secret'));
});
test('rejects conflicting policy classifications',()=>{
 assert.throws(()=>collectInventory(files,snapshot,{groups:[...policy.groups,...policy.groups]}),/Duplicate policy suffix/);
});
test('unclassified names stay visible and are not treated as approved',()=>{
 const e=collectInventory(files,snapshot,policy).entries.find(e=>e.name==='EXPO_PUBLIC_OTHER_ENABLED');
 assert.equal(e.policy,null);
 assert.equal(e.productionNamePresent,false);
 assert.equal(e.activationStatus,'not-approved-by-inventory');
});

test('dashboard public flags are independent from server flags and share the policy suffix',()=>{
 const report=collectInventory({
  'apps/dashboard/src/app/page.tsx':'process.env.NEXT_PUBLIC_OVERBACK_PRODUCT_LIFECYCLE_ENABLED'
 },snapshot,policy);
 assert.equal(report.entries.length,1);
 const [entry]=report.entries;
 assert.equal(entry.name,'NEXT_PUBLIC_OVERBACK_PRODUCT_LIFECYCLE_ENABLED');
 assert.equal(entry.policy.area,'catalog');
 assert.equal(entry.productionNamePresent,false);
});

test('explicit wrapper contracts require migrations, not proposals alone',()=>{
 const name='EXPO_PUBLIC_OTHER_ENABLED';
 const contracts={[name]:{requires:['EXPO_PUBLIC_OVERBACK_PRODUCT_LIFECYCLE_ENABLED'],rpc:['overback_catalog_example']}};
 const r=collectInventory(files,snapshot,policy,contracts);
 const entry=r.entries.find(e=>e.name===name);
 assert.deepEqual(entry.rpcCandidates,[]);
 assert.deepEqual(entry.contract.migrations[0].paths,['supabase/migrations/20260101_example.sql']);
 const proposalsOnly=Object.fromEntries(Object.entries(files).filter(([path])=>!path.startsWith('supabase/migrations/')));
 assert.throws(()=>collectInventory(proposalsOnly,snapshot,policy,contracts),/Missing migration/);
 assert.throws(()=>collectInventory(files,snapshot,policy,{[name]:{requires:['UNKNOWN'],rpc:[]}}),/Missing required flag/);
});
