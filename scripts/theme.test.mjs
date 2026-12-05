import test from 'node:test';
import assert from 'node:assert/strict';
import {theme,resolveTheme} from '../packages/theme/index.ts';
test('system and explicit preferences resolve consistently',()=>{
 for(const [p,s,r] of [['system','dark','dark'],['system','light','light'],['system',null,'light'],['light','dark','light'],['dark','light','dark']])assert.equal(resolveTheme(p,s),r);
});
test('brand tokens and semantic palette contract',()=>{
 assert.equal(theme.brand.primary,'#673DE6');
 assert.equal(theme.brand.accent,'#D6F75B');
 assert.deepEqual(Object.keys(theme.light),Object.keys(theme.dark));
 for(const v of [...Object.values(theme.light),...Object.values(theme.dark)])assert.match(v,/^#[0-9A-Fa-f]{6}$/);
 assert.ok(theme.control.minHeight>=44);
});
