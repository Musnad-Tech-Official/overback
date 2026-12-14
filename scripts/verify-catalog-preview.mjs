import {pathToFileURL} from 'node:url';

const projectOrigin='https://johhgogrpfauevaqjbbk.supabase.co';
const probeId='00000000-0000-4000-8000-000000000000';

// All RPCs below are STABLE, read-only functions. No mutation endpoint is called.
const publicReads=[
 ['overback_home_bestsellers',{p_region:probeId}],
 ['overback_home_price_reductions',{p_region:probeId}],
 ['overback_product_public_information',{p_product:probeId}],
 ['overback_product_variant_presentation',{p_product:probeId,p_region:probeId,p_currency:'YER'}],
 ['overback_search_catalog_offers',{p_region:probeId,p_currency:'YER',p_search:''}],
 ['overback_catalog_attribute_choices_v2',{p_region:probeId,p_currency:'YER'}],
 ['overback_browse_catalog',{p_region:probeId,p_currency:'YER'}],
];
const privateReads=[
 ['overback_catalog_product_summary',{p_ids:[probeId]}],
 ['overback_category_summary',{p_ids:[probeId]}],
];
const publicProjections=[
 'catalog_products?select=id,archived_at,brand_name',
 'catalog_variants?select=id,custom_attributes,image_url,color_hex',
 'home_product_sections?select=source_kind,layout,item_limit,subtitle,product_ids',
 'catalog_search_offers?select=product_id,brand_name',
];

export async function verifyCatalogPreview({url,key,request=fetch}){
 if(url!==projectOrigin||typeof key!=='string'||!key.startsWith('sb_publishable_'))throw Error('Unexpected catalog preview backend configuration');
 const headers={apikey:key,'Content-Type':'application/json'};
 async function call(path,body){
  const response=await request(new URL('/rest/v1/'+path,url),{headers,method:body?'POST':'GET',...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(15000)});
  let result,parsed=false;try{result=await response.json();parsed=true;}catch{/* malformed payload fails contract validation */}
  return {status:response.status,ok:response.ok,result,parsed};
 }
 for(const table of publicProjections){
  const {ok,result}=await call(table+'&limit=0');
  if(!ok||!Array.isArray(result)||result.length!==0)throw Error('Catalog projection unavailable: '+table.split('?')[0]);
 }
 for(const [fn,args] of publicReads){
  const {ok,result,parsed}=await call('rpc/'+fn,args);
  // Product detail deliberately returns SQL NULL for an absent or unpublished product.
  const shape=fn==='overback_product_public_information'?result===null:result!==null&&typeof result==='object';
  if(!ok||!parsed||!shape)throw Error('Public catalog contract unavailable: '+fn);
 }
 for(const [fn,args] of privateReads){
  const {status,result}=await call('rpc/'+fn,args);
  if(![401,403].includes(status)||result?.code!=='42501')throw Error('Catalog staff contract missing or anonymous access not denied: '+fn);
 }
 return {projections:publicProjections.length,publicReads:publicReads.length,privateReads:privateReads.length};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const app=process.argv[2];
 if(app!=='overback-web'&&app!=='overback-dashboard')throw Error('Unexpected preview application');
 const mobile=app==='overback-web';
 const counts=await verifyCatalogPreview({url:mobile?process.env.EXPO_PUBLIC_SUPABASE_URL:process.env.NEXT_PUBLIC_SUPABASE_URL,key:mobile?process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY});
 console.log('Verified catalog preview contracts: '+JSON.stringify(counts));
}
