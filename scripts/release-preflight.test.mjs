import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validatePublicConfig } from './release-preflight.mjs';

const url = 'https://abcdefghijklmnopqrst.supabase.co';
const key = 'sb_publishable_example_only_not_live';
const config = (prefix, origin = url, value = key) => ({
  [prefix + '_SUPABASE_URL']: origin,
  [prefix + '_SUPABASE_PUBLISHABLE_KEY']: value
});
for (const [app, prefix] of [['dashboard', 'NEXT_PUBLIC'], ['web', 'EXPO_PUBLIC']]) {
  test(app + ' accepts its own valid public configuration', () => {
    assert.deepEqual(validatePublicConfig(app, config(prefix)), []);
  });
  test(app + ' rejects missing configuration and the other app namespace', () => {
    assert.equal(validatePublicConfig(app, {}).length, 2);
    assert.equal(validatePublicConfig(app, config(prefix === 'NEXT_PUBLIC' ? 'EXPO_PUBLIC' : 'NEXT_PUBLIC')).length, 2);
  });
  test(app + ' rejects fixture, insecure and malformed origins', () => {
    for (const origin of ['https://overback-qa.invalid', 'http://abcdefghijklmnopqrst.supabase.co',
      url + '/rest/v1', url + '?x=y', 'https://user:pass@abcdefghijklmnopqrst.supabase.co']) {
      assert.equal(validatePublicConfig(app, config(prefix, origin)).length, 1);
    }
  });
  test(app + ' rejects secret keys, empty keys and isolated QA fixtures without leaking values', () => {
    for (const value of ['', 'sb_secret_never_print_this', 'sb_publishable_isolated_browser_fixture']) {
      const errors = validatePublicConfig(app, config(prefix, url, value));
      assert.equal(errors.length, 1);
      if (value) assert.ok(!errors.join(' ').includes(value));
    }
  });
}
test('invalid app fails closed', () => {
  assert.equal(validatePublicConfig('toString', {}).length, 1);
});
test('CLI exits nonzero on missing configuration and zero on valid format', () => {
  const file = fileURLToPath(new URL('./release-preflight.mjs', import.meta.url));
  assert.equal(spawnSync(process.execPath, [file, 'web'], { env: {}, encoding: 'utf8' }).status, 1);
  const good = spawnSync(process.execPath, [file, 'web'], { env: config('EXPO_PUBLIC'), encoding: 'utf8' });
  assert.equal(good.status, 0);
  assert.ok(!good.stdout.includes(key));
  assert.ok(!good.stdout.includes(url));
});

test('rejects incomplete dashboard features without logging flag values',()=>{
  for(const [feature,dependency] of [
    ['TRANSFER_CORRECTION','RECEIPT_HASH'],['MANUAL_TRANSFERS','MANUAL_ORDERS'],
    ['POS_PARTIAL_RETURNS','POS_RETURNS'],['PARTIAL_RETURNS','RETURNS']
  ]){
    const child='OVERBACK_'+feature+'_ENABLED', parent='OVERBACK_'+dependency+'_ENABLED';
    const env={...config('NEXT_PUBLIC'),[child]:'true',[parent]:'private-invalid-value'};
    const errors=validatePublicConfig('dashboard',env);
    assert.deepEqual(errors,[child+' requires '+parent]);
    assert.deepEqual(validatePublicConfig('dashboard',{...env,[parent]:'true'}),[]);
    assert.deepEqual(validatePublicConfig('dashboard',{...env,[child]:'false'}),[]);
  }
});
test('web partial returns require the customer returns workflow',()=>{
  const env={...config('EXPO_PUBLIC'),EXPO_PUBLIC_OVERBACK_PARTIAL_RETURNS_ENABLED:'true'};
  assert.equal(validatePublicConfig('web',env).length,1);
  assert.deepEqual(validatePublicConfig('web',{...env,EXPO_PUBLIC_OVERBACK_RETURNS_ENABLED:'true'}),[]);
});

test('a correction request must reach an enabled proof picker',()=>{
 const env={...config('EXPO_PUBLIC'),EXPO_PUBLIC_OVERBACK_TRANSFER_CORRECTION_ENABLED:'true'};
 assert.equal(validatePublicConfig('web',env).length,2);
 env.EXPO_PUBLIC_OVERBACK_RECEIPT_REPLACEMENTS_ENABLED='true';
 assert.equal(validatePublicConfig('web',env).length,1);
 env.EXPO_PUBLIC_CHECKOUT_TEST_ENABLED='true';
 assert.deepEqual(validatePublicConfig('web',env),[]);
});

test('native push and filtered notifications require a reachable inbox',()=>{
 for(const feature of ['PUSH','NOTIFICATION_FILTERS']){
  const env={...config('EXPO_PUBLIC'),['EXPO_PUBLIC_OVERBACK_'+feature+'_ENABLED']:'true'};
  assert.deepEqual(validatePublicConfig('web',env),[
   'EXPO_PUBLIC_OVERBACK_'+feature+'_ENABLED requires EXPO_PUBLIC_OVERBACK_NOTIFICATIONS_ENABLED'
  ]);
  assert.deepEqual(validatePublicConfig('web',{...env,EXPO_PUBLIC_OVERBACK_NOTIFICATIONS_ENABLED:'true'}),[]);
 }
});
