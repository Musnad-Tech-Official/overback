import test from 'node:test';
import assert from 'node:assert/strict';
import {theme,resolveTheme,productGridLayout} from '../packages/theme/index.ts';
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

test('text contrast meets WCAG AA for core and semantic tokens',()=>{
 const L=h=>{const rgb=h.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;};
 const ratio=(a,b)=>(Math.max(L(a),L(b))+.05)/(Math.min(L(a),L(b))+.05);
 const pairs=[[theme.brand.onPrimary,theme.brand.primary],[theme.brand.ink,theme.brand.accent]];
 for(const p of [theme.light,theme.dark])pairs.push([p.text,p.background],[p.text,p.surface],[p.muted,p.background],[p.muted,p.surface],[p.link,p.background],[p.link,p.surface],[p.success,p.successSurface],[p.danger,p.dangerSurface],[p.warning,p.warningSurface],[p.info,p.infoSurface]);
 for(const [fg,bg] of pairs)assert.ok(ratio(fg,bg)>=4.5,fg+' on '+bg+' contrast '+ratio(fg,bg));
});

test('product grid fits the available container on narrow phones, tablets and desktops',()=>{
 for(const [width,columns] of [[0,1],[279,1],[288,2],[328,2],[358,2],[618,3],[736,3],[968,4],[1160,4],[1600,4]]){
 const grid=productGridLayout(width);assert.equal(grid.columns,columns);assert.ok(grid.itemWidth>=0);assert.ok(grid.columns*grid.itemWidth+(grid.columns-1)*grid.gap<=Math.min(width,1160));if(columns>1)assert.ok(grid.itemWidth>=134);
 }
 assert.equal(productGridLayout(-1).itemWidth,0);assert.equal(productGridLayout(NaN).itemWidth,0);
});
