import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {canManageInventory,receiptLookupParams,receiptNamePattern} from '../../../lib/inventory-admin';
import {idSchema} from '@overback/validation';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
type Option={id:string;name:string};
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
export async function GET(request:Request){
 if(!hasAuthConfig())return new Response(null,{status:503,headers});
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageInventory(access.role))return new Response(null,{status:403,headers});
 const params=new URL(request.url).searchParams,p=receiptLookupParams(params),history=params.get('scope')==='history';
 if(!p||(params.has('scope')&&(!history||p.kind!=='supplier')))return new Response(null,{status:400,headers});
 try{
  let rows:unknown;
  if(p.kind==='supplier'){
   let q=client.from('inventory_suppliers').select('id,name_ar').order('name_ar').order('id');if(!history)q=q.eq('active',true);
   if(p.term)q=q.ilike('name_ar',receiptNamePattern(p.term));
   const r=await q.range(p.page*30,p.page*30+30);if(r.error)throw r.error;rows=r.data;
  }else{
   let q=client.from('catalog_variants').select('id,name_ar,sku,barcode,catalog_products!inner(name_ar)').order('sku').order('id');
   if(p.field==='sku'||p.field==='barcode')q=q.eq(p.field,p.term);
   else if(p.term)q=q.ilike(p.field==='product'?'catalog_products.name_ar':'name_ar',receiptNamePattern(p.term));
   const r=await q.range(p.page*30,p.page*30+30);if(r.error)throw r.error;rows=r.data;
  }
  if(!Array.isArray(rows)||rows.length>31)throw Error('Invalid lookup response');
  const options:Option[]=rows.map(r=>{
   if(!record(r)||!idSchema.safeParse(r.id).success||typeof r.id!=='string'||typeof r.name_ar!=='string')throw Error('Invalid option');
   if(p.kind==='supplier')return {id:r.id,name:r.name_ar};
   if(typeof r.sku!=='string'||!record(r.catalog_products)||typeof r.catalog_products.name_ar!=='string')throw Error('Invalid variant');
   return {id:r.id,name:r.catalog_products.name_ar+' / '+r.name_ar+' · '+r.sku};
  });
  return Response.json({rows:options.slice(0,30),more:options.length>30},{headers});
 }catch{return new Response(null,{status:503,headers});}
}
