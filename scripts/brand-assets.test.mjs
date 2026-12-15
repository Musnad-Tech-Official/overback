import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {theme,brandMark,brandGradient} from '../packages/theme/index.ts';
const root=new URL('../apps/mobile/',import.meta.url);
const config=JSON.parse(readFileSync(new URL('app.json',root),'utf8')).expo;
const crc32=buffer=>{let crc=0xffffffff;for(const x of buffer){crc^=x;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;};
for(const [path,size,transparent] of [[config.icon,1024,false],[config.android.adaptiveIcon.foregroundImage,1024,true],[config.android.adaptiveIcon.monochromeImage,1024,true],['./assets/brand/splash-icon.png',1024,true],[config.web.favicon,64,false]]){
 test('valid PNG: '+path,()=>{
  const b=readFileSync(new URL(path,root));assert.deepEqual([...b.subarray(0,8)],[137,80,78,71,13,10,26,10]);let off=8,ihdr,palette,alpha,end=false;const idat=[];
  while(off+12<=b.length){const len=b.readUInt32BE(off),name=b.toString('ascii',off+4,off+8),data=b.subarray(off+8,off+8+len);assert.ok(off+12+len<=b.length);assert.equal(crc32(b.subarray(off+4,off+8+len)),b.readUInt32BE(off+8+len));off+=12+len;if(name==='IHDR')ihdr=data;else if(name==='PLTE')palette=data;else if(name==='tRNS')alpha=data;else if(name==='IDAT')idat.push(data);else if(name==='IEND'){end=true;break;}}
  assert.ok(end&&off===b.length&&ihdr&&palette);assert.equal(ihdr.readUInt32BE(0),size);assert.equal(ihdr.readUInt32BE(4),size);assert.deepEqual([...ihdr.subarray(8)],[8,3,0,0,0]);assert.equal(!!alpha,transparent);if(alpha)assert.ok(alpha.includes(0)&&alpha.includes(255));const raw=inflateSync(Buffer.concat(idat),{maxOutputLength:size*(size+1)});assert.equal(raw.length,size*(size+1));for(let y=0;y<size;y++){assert.equal(raw[y*(size+1)],0);for(let x=1;x<=size;x++)assert.ok(raw[y*(size+1)+x]<palette.length/3);}
 });
}
test('SVG shares canonical geometry and palette',()=>{const svg=readFileSync(new URL('../assets/brand/mark.svg',import.meta.url),'utf8');for(const value of Object.values(brandMark))assert.ok(svg.includes(value));for(const color of brandGradient)assert.ok(svg.includes(color));assert.ok(svg.includes('fill-rule="evenodd"'));assert.equal(svg,readFileSync(new URL('../apps/dashboard/public/overback-mark.svg',import.meta.url),'utf8'));});
