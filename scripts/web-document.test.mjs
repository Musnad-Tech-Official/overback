import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
const dist=resolve('apps/mobile/dist');
for(const route of ['index','login','account-access','account','browse','favorites','cart','my-shop','product','onboarding','onboarding-preview','design-gallery']){
 test('Arabic web document preserves Expo resources: '+route,()=>{
  const candidates=[resolve(dist,route+'.html'),resolve(dist,route,'index.html')];
  const path=candidates.find(existsSync);
  assert.ok(path,'Missing static route '+route);
  const html=readFileSync(path,'utf8');
  assert.match(html,/<html\b[^>]*\blang=["']ar["']/i);
  assert.match(html,/<html\b[^>]*\bdir=["']rtl["']/i);
  assert.match(html,/<div\b[^>]*\bid=["']root["']/i);
  assert.match(html,/<script\b[^>]*\bsrc=["'][^"']*\/_expo\/static\/js\//i);
  assert.match(html,/<link\b[^>]*\bhref=["'][^"']*favicon/i);
 });
}
