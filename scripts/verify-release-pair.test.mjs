import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyReleasePair} from './verify-release-pair.mjs';

const sha='a'.repeat(40), stageRef='abcdefghijklmnopqrst', prodRef='johhgogrpfauevaqjbbk';
const df='OVERBACK_PRODUCT_LIFECYCLE_ENABLED',wf='EXPO_PUBLIC_OVERBACK_PRODUCT_INFORMATION_ENABLED',old='OVERBACK_OLD_ENABLED';
function fixture(){
 const manifest={schema:1,target:'staging',sourceSha:sha,backendRef:stageRef,apps:{dashboard:{flags:{[df]:true,[old]:null}},web:{flags:{[wf]:false}}}};
 const inventory={sourceSha:sha,entries:[{app:'dashboard',name:df},{app:'web',name:wf}],configuredWithoutSource:[{app:'dashboard',name:old}]};
 const actual={dashboard:{NEXT_PUBLIC_SUPABASE_URL:'https://'+stageRef+'.supabase.co',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test_only_example',[df]:'true'},web:{EXPO_PUBLIC_SUPABASE_URL:'https://'+stageRef+'.supabase.co',EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test_only_example',[wf]:'false'}};
 return {manifest,inventory,actual,sourceSha:sha};
}
test('accepts both explicit matching namespaces, same source and isolated backend',()=>assert.deepEqual(verifyReleasePair(fixture()),[]));
test('rejects staging with the production database even when both URLs match',()=>{
 const f=fixture();f.manifest.backendRef=prodRef;
 f.actual.dashboard.NEXT_PUBLIC_SUPABASE_URL='https://'+prodRef+'.supabase.co';
 f.actual.web.EXPO_PUBLIC_SUPABASE_URL=f.actual.dashboard.NEXT_PUBLIC_SUPABASE_URL;
 assert.ok(verifyReleasePair(f).includes('Staging cannot use production backend'));
});
test('rejects source mismatch and cross-app backend mismatch',()=>{
 const f=fixture();f.inventory.sourceSha='b'.repeat(40);
 f.actual.web.EXPO_PUBLIC_SUPABASE_URL='https://'+prodRef+'.supabase.co';
 const e=verifyReleasePair(f);assert.ok(e.some(x=>x.includes('SHA must match')));assert.ok(e.includes('web: backend identity mismatch'));
});
test('rejects absent decision, unexpected flag, and null vs explicit false',()=>{
 const f=fixture();delete f.manifest.apps.dashboard.flags[df];f.actual.web.EXPO_PUBLIC_UNKNOWN_ENABLED='true';f.actual.dashboard[old]='false';
 const e=verifyReleasePair(f);assert.ok(e.includes('dashboard: missing decision: '+df));assert.ok(e.includes('web: missing decision: EXPO_PUBLIC_UNKNOWN_ENABLED'));assert.ok(e.includes('dashboard: flag mismatch: '+old));
});
test('rejects invalid configuration without emitting values',()=>{
 const f=fixture();f.actual.dashboard.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY='sb_secret_never_print_this';
 f.actual.web[wf]='invalid-private-value';
 const e=verifyReleasePair(f).join(' ');
 assert.ok(e.includes('PUBLISHABLE_KEY'));assert.ok(e.includes('flag mismatch'));assert.ok(!e.includes('never_print_this'));assert.ok(!e.includes('invalid-private-value'));
});
test('production rejects wrong backend and development gallery',()=>{
 const f=fixture();f.manifest.target='production';f.manifest.apps.web.flags.EXPO_PUBLIC_DESIGN_GALLERY_ENABLED=true;f.actual.web.EXPO_PUBLIC_DESIGN_GALLERY_ENABLED='true';
 const e=verifyReleasePair(f);assert.ok(e.includes('Production backend identity mismatch'));assert.ok(e.includes('web: development gallery prohibited in production'));
});

test('dashboard cannot request an image the customer has no way to submit',()=>{
 const f=fixture();
 const enable=(app,name)=>{
  f.inventory.entries.push({app,name});
  f.actual[app][name]='true';
  f.manifest.apps[app].flags[name]=true;
 };
 enable('dashboard','OVERBACK_RECEIPT_HASH_ENABLED');
 enable('dashboard','OVERBACK_TRANSFER_CORRECTION_ENABLED');
 assert.deepEqual(verifyReleasePair(f),['dashboard: receipt correction requires web correction support']);
 enable('web','EXPO_PUBLIC_OVERBACK_TRANSFER_CORRECTION_ENABLED');
 enable('web','EXPO_PUBLIC_OVERBACK_RECEIPT_REPLACEMENTS_ENABLED');
 enable('web','EXPO_PUBLIC_CHECKOUT_TEST_ENABLED');
 assert.deepEqual(verifyReleasePair(f),[]);
});
