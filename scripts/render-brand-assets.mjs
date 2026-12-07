// Canonical vector rasterizer: deterministic indexed PNGs, no dependencies.
// White inverse assets on purple; transparent edges and parcel knockout.
import {readFileSync,writeFileSync} from 'node:fs';
import {deflateSync} from 'node:zlib';
import {brandMark,theme} from '../packages/theme/index.ts';
const path=brandMark.outline+' '+brandMark.parcel;
function contours(d){
 const tokens=d.match(/[MLCQZ]|-?[0-9]+(?:\.[0-9]+)?/g);let i=0,cur=[0,0],start,poly,all=[];
 const point=()=>[Number(tokens[i++]),Number(tokens[i++])];
 while(i<tokens.length){
  const op=tokens[i++];
  if(op==='M'){cur=point();start=cur;poly=[cur];all.push(poly);}
  else if(op==='L'){cur=point();poly.push(cur);}
  else if(op==='C'||op==='Q'){
   const a=cur,b=point(),c=point(),end=op==='C'?point():c;
   for(let j=1;j<=32;j++){const t=j/32,s=1-t;poly.push([0,1].map(k=>op==='C'?s*s*s*a[k]+3*s*s*t*b[k]+3*s*t*t*c[k]+t*t*t*end[k]:s*s*a[k]+2*s*t*b[k]+t*t*end[k]));}
   cur=end;
  }else if(op==='Z'){poly.push(start);cur=start;}
  else throw Error('Unknown path op '+op);
 }
 return all;
}
const polys=contours(path);
function raster(size,scale,transparent){
 const coverage=new Uint8Array(size*size),n=4;
 for(let row=0;row<size*n;row++){
  const y=((row+.5)/(size*n)-.5)*120/scale+60;
  const xs=[];
  for(const p of polys)for(let j=1;j<p.length;j++){const [a,b]=[p[j-1],p[j]];if((a[1]>y)!==(b[1]>y))xs.push(a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]));}
  xs.sort((a,b)=>a-b);
  for(let i=0;i+1<xs.length;i+=2){
   const lo=Math.max(0,Math.ceil(((xs[i]-60)*scale/120+.5)*size*n-.5));
   const hi=Math.min(size*n,Math.ceil(((xs[i+1]-60)*scale/120+.5)*size*n-.5));
   for(let x=lo;x<hi;x++)coverage[Math.floor(row/n)*size+Math.floor(x/n)]++;
  }
 }
 const bg=theme.brand.primary.match(/[0-9A-F]{2}/gi).map(x=>parseInt(x,16));
 const palette=Buffer.from(Array.from({length:17},(_,i)=>transparent?[255,255,255]:bg.map(c=>Math.round(c+(255-c)*i/16))).flat());
 const alpha=Buffer.from(Array.from({length:17},(_,i)=>Math.round(255*i/16)));
 const raw=Buffer.alloc(size*(size+1));
 for(let y=0;y<size;y++)raw.set(coverage.subarray(y*size,(y+1)*size),y*(size+1)+1);
 const crc=b=>{let c=0xffffffff;for(const x of b){c^=x;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;};
 const chunk=(name,data)=>{const h=Buffer.alloc(8),t=Buffer.alloc(4);h.writeUInt32BE(data.length);h.write(name,4);t.writeUInt32BE(crc(Buffer.concat([h.subarray(4),data])));return Buffer.concat([h,data,t]);};
 const header=Buffer.alloc(13);header.writeUInt32BE(size);header.writeUInt32BE(size,4);header[8]=8;header[9]=3;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('PLTE',palette),...(transparent?[chunk('tRNS',alpha)]:[]),chunk('IDAT',deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
const root=new URL('../apps/mobile/assets/brand/',import.meta.url);
for(const [name,size,scale,transparent] of [['icon.png',1024,.8,false],['adaptive-icon.png',1024,.64,true],['adaptive-monochrome.png',1024,.64,true],['splash-icon.png',1024,.82,true],['favicon.png',64,.88,false]]){
 const data=raster(size,scale,transparent),file=new URL(name,root);
 writeFileSync(file,data);
}
