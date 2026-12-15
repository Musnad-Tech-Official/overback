import assert from 'node:assert/strict';
import { createPublicClient as mobile } from '../apps/mobile/src/lib/supabase.ts';
import { createPublicClient as dashboard } from '../apps/dashboard/src/lib/supabase.ts';

const url = process.env.OVERBACK_SMOKE_URL;
const key = process.env.OVERBACK_SMOKE_PUBLISHABLE_KEY;
assert.equal(url, 'https://johhgogrpfauevaqjbbk.supabase.co', 'Unexpected Supabase project');
assert.ok(key?.startsWith('sb_publishable_'), 'A publishable key is required');
for (const prefix of ['EXPO_PUBLIC', 'NEXT_PUBLIC']) {
  process.env[prefix + '_SUPABASE_URL'] = url;
  process.env[prefix + '_SUPABASE_PUBLISHABLE_KEY'] = key;
}
const settings = await fetch(url + '/auth/v1/settings', {
  headers: { apikey: key }, signal: AbortSignal.timeout(20000)
});
assert.equal(settings.status, 200, 'Auth settings endpoint unavailable');
console.log('Public Auth API reachable (HTTP 200)');
for (const [name, create] of [['Expo', mobile], ['Dashboard', dashboard]]) {
  const client = create();
  const result = await client.from('overback_ci_probe_missing').select('*').limit(1).abortSignal(AbortSignal.timeout(20000));
  // Deliberately absent relation: proves the request reached the Data API without creating or accessing business data.
  assert.equal(result.status, 404, name + ' Data API returned unexpected status');
  assert.equal(result.error?.code, 'PGRST205', name + ' Data API returned unexpected code');
  console.log(name + ' public client reached Data API (expected missing relation)');
  for(const [table,columns] of [['pricing_regions','id,name_ar'],['catalog_categories','id,name_ar'],['currencies','code'],['catalog_offers','variant_id,display_price']]){
    const read=await client.from(table).select(columns).limit(1).abortSignal(AbortSignal.timeout(20000));
    assert.equal(read.status,200,name+' live '+table+' read failed');
    assert.equal(read.error,null);
    console.log(name+' live '+table+' read passed');
  }
}
console.log('Supabase public connectivity smoke passed; live public catalog reads checked; authenticated Dashboard writes are not tested.');
