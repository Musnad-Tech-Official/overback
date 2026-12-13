import {hasAuthConfig,serverAuth} from '../../../../lib/server-auth';
import {resolveStaffAccess} from '../../../../lib/staff-access';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
export async function GET(request:Request){
 if(!hasAuthConfig())return new Response('Unavailable',{status:503,headers});
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin'].includes(access.role))return new Response('Forbidden',{status:403,headers});
 const value=new URL(request.url).searchParams.get('page')??'0';if(!/^\d{1,4}$/.test(value))return new Response('Invalid page',{status:400,headers});
 const page=Number(value);
 const attrs=(process.env.OVERBACK_VARIANT_ATTRIBUTES_ENABLED==='true'?',color_ar,size_ar,capacity_ar,material_ar':'')+(process.env.OVERBACK_CUSTOM_OPTIONS_ENABLED==='true'?',custom_attributes':'');
 const {data,error}=await client.from('catalog_products').select('id,category_id,name_ar,description'+(process.env.OVERBACK_SEARCH_V2_ENABLED==='true'?',brand_name':'')+',active,image_url,gallery_urls,specifications,catalog_variants(id,name_ar,sku,barcode,active'+attrs+',catalog_prices(region_id,price_yer:price_yer::text,active))').order('id').range(page*30,page*30+29);
 if(error)return new Response('Export unavailable',{status:503,headers});
 return new Response(JSON.stringify({format:'overback.catalog.snapshot.v1',page,products:data??[]},null,2),{headers:{...headers,'Content-Type':'application/json; charset=utf-8','Content-Disposition':'attachment; filename="overback-catalog-page-'+(page+1)+'.json"'}});
}
