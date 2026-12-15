import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {receiptLookupParams,receiptNamePattern} from '../../../lib/inventory-admin';
import {idSchema} from '@overback/validation';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
export async function GET(request:Request){
 if(!hasAuthConfig()||process.env.OVERBACK_GROUP_COUPONS_ENABLED!=='true'||process.env.OVERBACK_PROMOTIONS_DRAFTS_ENABLED!=='true')return new Response(null,{status:503,headers});
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin'].includes(access.role))return new Response(null,{status:403,headers});
 const p=receiptLookupParams(new URL(request.url).searchParams);
 if(!p||p.kind!=='variant')return new Response(null,{status:400,headers});
 try{
  let q=client.from('catalog_variants').select('id,name_ar,sku,catalog_products!inner(name_ar,active,catalog_categories!inner(active))').eq('active',true).eq('catalog_products.active',true).eq('catalog_products.catalog_categories.active',true).order('sku').order('id');
  if(p.field==='sku'||p.field==='barcode')q=q.eq(p.field,p.term);else if(p.term)q=q.ilike(p.field==='product'?'catalog_products.name_ar':'name_ar',receiptNamePattern(p.term));
  const r=await q.range(p.page*30,p.page*30+30);
  if(r.error||!Array.isArray(r.data)||r.data.length>31)throw Error('lookup failed');
  const rows=(r.data as unknown[]).map(x=>{
   const v=x as {id:unknown;name_ar:unknown;sku:unknown;catalog_products:{name_ar:unknown}};
   if(!v||!idSchema.safeParse(v.id).success||typeof v.id!=='string'||typeof v.name_ar!=='string'||typeof v.sku!=='string'||typeof v.catalog_products?.name_ar!=='string')throw Error('invalid variant');
   return {id:v.id,name:v.catalog_products.name_ar+' / '+v.name_ar+' · '+v.sku};
  });
  return Response.json({rows:rows.slice(0,30),more:rows.length>30},{headers});
 }catch{return new Response(null,{status:503,headers});}
}
