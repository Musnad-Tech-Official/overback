'use server';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {optionKey,parseInitialOptions,parseInitialPricePlan} from '../../lib/product-option-builder';
import {customKey,parseCustomOptions,parseInitialCustomOptions} from '../../lib/custom-option-builder';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess} from '../../lib/staff-access';
import {canManageCatalog,parseCatalogMutation,sectionOf,validId,tables,isPricingSetting,parsePricingEditSnapshot,parsePriceEditSnapshot} from '../../lib/catalog-admin';
export async function saveCatalog(form:FormData){
 const section=sectionOf(form.get('section'));
 const product=String(form.get('return_product')??'');
 const workspace=String(form.get('return_workspace')??'');
 const url=validId(workspace)?'/catalog/products/'+workspace+'?from=catalog':'/catalog?section='+section+(section==='variants'&&validId(product)?'&product='+product:'');
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageCatalog(access.role))redirect('/');
 const mutation=parseCatalogMutation(form);if(!mutation)redirect(url+'&status=invalid');
 if(section==='categories'&&!mutation.key&&form.get('auto_sort')==='yes'){const last=await client.from('catalog_categories').select('sort_order').order('sort_order',{ascending:false}).limit(1).maybeSingle();if(last.error)redirect(url+'&status=failed');mutation.values.sort_order=Math.min(100000,Number(last.data?.sort_order??-1)+1);}
 const settingEdit=!!mutation.key&&isPricingSetting(section);
 const expectedSetting=settingEdit?parsePricingEditSnapshot(section,form.get('expected_setting')):null;
 if(settingEdit&&!expectedSetting)redirect(url+'&status=settings-stale');
 const priceEdit=section==='prices'&&!!mutation.key,expectedPrice=priceEdit?parsePriceEditSnapshot(form.get('expected_price')):null;
 if(priceEdit&&!expectedPrice)redirect(url+'&status=price-conflict');
 const lifecycle=section==='products'&&process.env.OVERBACK_PRODUCT_LIFECYCLE_ENABLED==='true';
 const creatingProduct=section==='products'&&lifecycle&&!mutation.key&&process.env.OVERBACK_PRODUCT_OPTION_BUILDER_ENABLED==='true';
 const custom=parseInitialCustomOptions(form);
 if(custom===null||custom&&(!creatingProduct||process.env.OVERBACK_CUSTOM_OPTIONS_ENABLED!=='true'))redirect(url+'&new=1&status=invalid-options');
 const initial=creatingProduct&&!custom?parseInitialOptions(form):undefined;
 if(initial===null)redirect(url+'&new=1&status=invalid-options');
 const initialKeys=custom?custom.map(customKey):initial?(initial.simple?['simple']:initial.rows.map(optionKey)):[];
 const count=initialKeys.length;
 const initialPrices=parseInitialPricePlan(form,initialKeys);
 if(initialPrices===null||initialPrices.length&&((!initial&&!custom)||process.env.OVERBACK_PRODUCT_PRICE_MATRIX_ENABLED!=='true'))redirect(url+'&new=1&status=invalid-prices');
 if(initialPrices.length){
  const regionIds=[...new Set(initialPrices.map(r=>r.region_id))];
  const regions=await client.from('pricing_regions').select('id').eq('active',true).in('id',regionIds);
  if(regions.error||regions.data?.length!==regionIds.length)redirect(url+'&new=1&status=invalid-regions');
 }
 if(lifecycle){if(mutation.key)delete mutation.values.active;else mutation.values.active=false;}
 let ok=false,duplicate=false,stale=false,createdProduct:string|null=null;
 try{
  if(mutation.key){
   let query=client.from(mutation.table).update(mutation.values);
   for(const [key,value] of Object.entries(mutation.key))query=query.eq(key,value);
   if(lifecycle)query=query.is('archived_at',null);
   if(expectedSetting)for(const [key,value] of Object.entries(expectedSetting))query=query.eq(key,value);
   if(expectedPrice)for(const [key,value] of Object.entries(expectedPrice))query=query.eq(key,value);
   const result=await query.select().maybeSingle();ok=!result.error&&!!result.data;duplicate=result.error?.code==='23505';stale=(settingEdit||priceEdit)&&!result.error&&!result.data;
  }else{
   const result=await client.from(mutation.table).insert(mutation.values).select().single();ok=!result.error&&!!result.data;duplicate=result.error?.code==='23505';if(lifecycle&&ok&&typeof result.data?.id==='string'&&validId(result.data.id))createdProduct=result.data.id;
  }
 }catch{/* Report only a generic failure, never server details. */}
 if(createdProduct){
  let status='saved';
  if(custom){
   status='initial-options-unconfirmed';
   try{const result=await client.rpc('overback_generate_custom_product_options',{p_product:createdProduct,p_rows:custom});if(!result.error&&result.data===custom.length)status='options-created';}catch{/* Draft retained; check options before retry. */}
  }else if(initial){
   status='initial-options-unconfirmed';
   try{
    const result=await client.rpc('overback_generate_product_options',{p_product:createdProduct,p_simple:initial.simple,p_rows:initial.rows});
    if(!result.error&&result.data===(initial.simple?1:initial.rows.length))status='options-created';
   }catch{/* Draft is already saved; verify options before retrying. */}
  }
  if(status==='options-created'&&(initial||custom)&&initialPrices.length){
   status='initial-prices-unconfirmed';
   try{
    const variants=await client.from('catalog_variants').select('*').eq('product_id',createdProduct).limit(51);
    const rows=variants.data??[];
    let matches=false;const identity=new Map<string,string>();
    if(custom){
     const parsed=parseCustomOptions(rows.map(v=>v.custom_attributes));
     const expected=new Set(custom.map(customKey));
     matches=!!parsed&&parsed.length===count&&parsed.every(v=>expected.has(customKey(v)));
     if(parsed)parsed.forEach((v,i)=>identity.set(customKey(v),String(rows[i]?.id??'')));
    }else if(initial){
     const expected=new Set(initial.rows.map(optionKey));
     const actual=rows.map(v=>optionKey({color_ar:v.color_ar??null,size_ar:v.size_ar??null,capacity_ar:v.capacity_ar??null,material_ar:v.material_ar??null}));
     matches=initial.simple?rows.length===1&&rows[0]?.name_ar==='قياسي'&&actual[0]===JSON.stringify([null,null,null,null]):new Set(actual).size===expected.size&&actual.every(key=>expected.has(key));
     actual.forEach((key,i)=>identity.set(initial.simple?'simple':key,String(rows[i]?.id??'')));
    }
    if(!variants.error&&rows.length===count&&matches&&rows.every(v=>v.active===true&&validId(v.id))){
     const prices=initialPrices.map(r=>({variant_id:identity.get(r.option_key),region_id:r.region_id,price:r.price,expected:null,expected_active:null}));
     if(prices.some(p=>!p.variant_id||!validId(p.variant_id)))throw Error('unresolved option identity');
     const saved=await client.rpc('overback_save_product_prices',{p_product:createdProduct,p_rows:prices});
     if(!saved.error&&saved.data===prices.length)status='initial-prices-saved';
    }
   }catch{/* Existing draft and options remain; check price matrix before retrying. */}
  }
  redirect('/catalog/products/'+createdProduct+'?status='+status);
 }
 if(ok){revalidatePath('/catalog');if(validId(workspace))revalidatePath('/catalog/products/'+workspace);}
 redirect(url+'&status='+(ok?'saved':duplicate?'duplicate-code':stale?(priceEdit?'price-conflict':'settings-stale'):'failed'));
}

/** Only visibility changes for ordinary catalog entities; never deletes historical records. */
export async function changeCatalogVisibility(form:FormData){
 const section=form.get('section'),id=String(form.get('id')??''),expected=form.get('expected');
 if(section!=='products'&&section!=='categories'&&section!=='variants'&&section!=='regions'&&section!=='delivery'&&section!=='prices')redirect('/catalog?status=invalid');
 const url='/catalog?section='+section;
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageCatalog(access.role))redirect('/');
 if(section==='products'&&process.env.OVERBACK_PRODUCT_LIFECYCLE_ENABLED==='true')redirect(url+'&status=invalid');
 const keys=id.split(':');
 if((section==='prices'?keys.length!==2||!keys.every(validId):!validId(id))||(expected!=='true'&&expected!=='false')||form.get('confirmed')!=='yes')redirect(url+'&status=invalid');
 let status='failed';
 try{
  let query=client.from(tables[section]).update({active:expected==='false'}).eq('active',expected==='true');
  query=section==='prices'?query.eq('variant_id',keys[0]!).eq('region_id',keys[1]!):query.eq('id',id);
  const result=await query.select(section==='prices'?'variant_id,region_id':'id').maybeSingle();
  status=result.error?'failed':result.data?'visibility-saved':'visibility-stale';
 }catch{}
 redirect(url+'&status='+status);
}

export async function manageProductLifecycle(form:FormData){
 const url='/catalog?section=products',id=String(form.get('id')??''),action=String(form.get('action')??''),expected=String(form.get('expected')??''),archive=String(form.get('archive')??'');
 if(!hasAuthConfig()||process.env.OVERBACK_PRODUCT_LIFECYCLE_ENABLED!=='true')redirect(url+'&status=failed');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageCatalog(access.role))redirect('/');
 const outcomes:Record<string,string>={publish:'published',unpublish:'unpublished',archive:'archived',restore:'restored',delete:'deleted'};
 if(!validId(id)||!Object.hasOwn(outcomes,action)||!['true','false'].includes(expected)||(archive&&!Number.isFinite(Date.parse(archive)))||form.get('confirmed')!=='yes')redirect(url+'&status=invalid');
 let status='failed';
 try{
  const r=action==='delete'?await client.rpc('overback_delete_unused_product_draft',{p_id:id,p_expected_active:expected==='true',p_expected_archive:archive||null}):await client.rpc('overback_product_lifecycle',{p_id:id,p_action:action,p_expected_active:expected==='true',p_expected_archive:archive||null});
  if(!r.error&&r.data===outcomes[action])status=outcomes[action]!;
  else if(r.error?.code==='40001')status='visibility-stale';
  else if(r.error?.message==='product_not_ready')status='product-not-ready';
  else if(['product_has_dependencies','option_has_dependencies','option_cleanup_restricted'].includes(r.error?.message??'')||r.error?.code==='23503')status='product-has-dependencies';
  else if(action==='delete'&&(r.error?.code==='PGRST202'||r.error?.code==='42883'))status='delete-unavailable';
  else if(r.error?.message==='product_archived'||r.error?.message==='product_missing')status='visibility-stale';
 }catch{}
 revalidatePath('/catalog');revalidatePath('/catalog/products/'+id);
 if(String(form.get('return_workspace')??'')===id&&!(action==='delete'&&status==='deleted'))redirect('/catalog/products/'+id+'?status='+status);
 redirect(url+(action==='restore'?'&active=false':action==='archive'?'&archived=1':'')+'&status='+status);
}

/** A bounded batch of independent guarded operations. No deletes and no automatic retries. */
export async function manageProductBatch(_previous:{message:string;results:{id:string;status:string}[]},form:FormData):Promise<{message:string;results:{id:string;status:string}[]}>{
 const invalid={message:'تحقق من المنتجات المحددة والإجراء المطلوب.',results:[]};
 if(!hasAuthConfig()||process.env.OVERBACK_PRODUCT_LIFECYCLE_ENABLED!=='true')return invalid;
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageCatalog(access.role))redirect('/');
 const action=String(form.get('batch_action')??'');
 const outcomes:Record<string,string>={publish:'published',unpublish:'unpublished',archive:'archived',restore:'restored'};
 if(!Object.hasOwn(outcomes,action)||form.get('confirmed')!=='yes')return invalid;
 const entries=form.getAll('batch_product');
 if(!entries.length||entries.length>10)return invalid;
 const selected:{id:string;active:boolean;archive:string|null}[]=[];
 for(const entry of entries){
  if(typeof entry!=='string'||entry.length>160)return invalid;
  const parts=entry.split('|'),[id,expected,archive]=parts;
  if(parts.length!==3||!id||!validId(id)||!['true','false'].includes(expected??'')||(archive&&!Number.isFinite(Date.parse(archive)))||selected.some(row=>row.id===id))return invalid;
  if(action==='restore'?!archive:!!archive)return invalid;
  if(action==='publish'&&expected==='true'||action==='unpublish'&&expected==='false')return invalid;
  selected.push({id,active:expected==='true',archive:archive||null});
 }
 const results:{id:string;status:string}[]=[];
 for(const row of selected){
  let status='unknown';
  try{
   const r=await client.rpc('overback_product_lifecycle',{p_id:row.id,p_action:action,p_expected_active:row.active,p_expected_archive:row.archive});
   if(!r.error&&r.data===outcomes[action])status='success';
   else if(r.error?.code==='40001'||['product_missing','product_archived'].includes(r.error?.message??''))status='stale';
   else if(r.error?.message==='product_not_ready')status='not-ready';
   else if(r.error?.code==='42501')status='denied';
  }catch{/* Unknown outcome: do not retry. */}
  results.push({id:row.id,status});
 }
 revalidatePath('/catalog');
 return {message:'تمت معالجة الطلب. راجع نتيجة كل منتج وحدّث القائمة قبل إجراء جديد.',results};
}

export async function deleteCategory(form:FormData){
 const href='/catalog?section=categories&status=',id=String(form.get('id')??''),name=String(form.get('expected_name')??''),order=String(form.get('expected_order')??'');
 if(!hasAuthConfig()||process.env.OVERBACK_CATEGORY_MANAGEMENT_ENABLED!=='true')redirect(href+'failed');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageCatalog(access.role))redirect('/');
 if(!validId(id)||!name||name.length>100||!/^\d{1,6}$/.test(order)||Number(order)>100000||form.get('confirmed')!=='yes')redirect(href+'invalid');
 let status='failed';
 try{const r=await client.rpc('overback_delete_unused_category',{p_id:id,p_expected_name:name,p_expected_order:Number(order)});
 if(!r.error&&r.data==='deleted')status='category-deleted';else if(r.error?.code==='40001')status='visibility-stale';else if(r.error?.message==='category_has_dependencies'||r.error?.code==='23503')status='category-retained';}catch{}
 revalidatePath('/catalog');redirect(href+status);
}
export async function reorderCategories(form:FormData){
 const href='/catalog?section=categories&status=';
 if(!hasAuthConfig()||process.env.OVERBACK_CATEGORY_MANAGEMENT_ENABLED!=='true')redirect(href+'failed');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageCatalog(access.role))redirect('/');
 const expected=form.getAll('expected').map(String),order=form.getAll('ordered').map(String);
 if(form.get('confirmed')!=='yes'||expected.length<1||expected.length>50||order.length!==expected.length||!expected.every(validId)||!order.every(validId)||new Set(expected).size!==expected.length||new Set(order).size!==order.length||!order.every(id=>expected.includes(id)))redirect(href+'invalid');
 let status='failed';try{const r=await client.rpc('overback_reorder_categories',{p_expected:expected,p_order:order});
 if(!r.error&&r.data===order.length)status='category-order-saved';else if(r.error?.code==='40001')status='visibility-stale';}catch{}
 revalidatePath('/catalog');redirect(href+status);
}
