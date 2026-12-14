import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyCatalogPreview} from './verify-catalog-preview.mjs';
const base={url:'https://johhgogrpfauevaqjbbk.supabase.co',key:'sb_publishable_fixture'};
const denied=new Set(['overback_catalog_product_summary','overback_category_summary']);
function mock(fail){
 const calls=[];
 const request=async(url,options)=>{
  const fn=url.pathname.split('/').at(-1);
  calls.push({url,options});
  if(fail===fn)return Response.json({code:'PGRST202'},{status:404});
  if(denied.has(fn))return fail==='anonymous-leak'?Response.json([]):Response.json({code:'42501'},{status:401});
  if(fn==='overback_product_public_information')return fail==='malformed-detail'?new Response('not JSON'):Response.json(null);
  return Response.json([]);
 };
 return {request,calls};
}
test('catalog activation verifies public reads and denies anonymous staff reads',async()=>{
 const {request,calls}=mock();
 assert.deepEqual(await verifyCatalogPreview({...base,request}),{projections:4,publicReads:7,privateReads:2});
 assert.equal(calls.length,13);
 assert.ok(calls.every(c=>c.url.origin===base.url&&c.options.redirect==='error'&&c.options.headers.apikey===base.key));
 assert.ok(calls.filter(c=>c.options.method==='GET').every(c=>c.url.searchParams.get('limit')==='0'));
 assert.ok(calls.filter(c=>c.options.method==='POST').every(c=>c.url.pathname.startsWith('/rest/v1/rpc/')));
});
test('wrong backend and non-publishable credentials fail before requests',async()=>{
 const {request,calls}=mock();
 await assert.rejects(verifyCatalogPreview({...base,url:'https://other.supabase.co',request}),/Unexpected catalog preview backend/);
 await assert.rejects(verifyCatalogPreview({...base,key:'secret',request}),/Unexpected catalog preview backend/);
 assert.equal(calls.length,0);
});
test('missing schema contract or anonymous staff access fails closed',async()=>{
 for(const name of ['catalog_products','overback_browse_catalog','overback_category_summary','anonymous-leak','malformed-detail']){
  await assert.rejects(verifyCatalogPreview({...base,request:mock(name).request}),/Catalog projection unavailable|Public catalog contract unavailable|anonymous access not denied/);
 }
});
