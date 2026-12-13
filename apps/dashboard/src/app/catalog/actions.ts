'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess} from '../../lib/staff-access';
import {canManageCatalog,parseCatalogMutation,sectionOf,validId,tables} from '../../lib/catalog-admin';
export async function saveCatalog(form:FormData){
 const section=sectionOf(form.get('section'));
 const product=String(form.get('return_product')??'');
 const workspace=String(form.get('return_workspace')??'');
 const url=validId(workspace)?'/catalog/products/'+workspace+'?from=catalog':'/catalog?section='+section+(section==='variants'&&validId(product)?'&product='+product:'');
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageCatalog(access.role))redirect('/');
 const mutation=parseCatalogMutation(form);if(!mutation)redirect(url+'&status=invalid');
 const lifecycle=section==='products'&&process.env.OVERBACK_PRODUCT_LIFECYCLE_ENABLED==='true';
 if(lifecycle){if(mutation.key)delete mutation.values.active;else mutation.values.active=false;}
 let ok=false,duplicate=false,createdProduct:string|null=null;
 try{
  if(mutation.key){
   let query=client.from(mutation.table).update(mutation.values);
   for(const [key,value] of Object.entries(mutation.key))query=query.eq(key,value);
   if(lifecycle)query=query.is('archived_at',null);
   const result=await query.select().maybeSingle();ok=!result.error&&!!result.data;duplicate=result.error?.code==='23505';
  }else{
   const result=await client.from(mutation.table).insert(mutation.values).select().single();ok=!result.error&&!!result.data;duplicate=result.error?.code==='23505';if(lifecycle&&ok&&typeof result.data?.id==='string'&&validId(result.data.id))createdProduct=result.data.id;
  }
 }catch{/* Report only a generic failure, never server details. */}
 if(createdProduct)redirect('/catalog/products/'+createdProduct+'?status=saved');
 redirect(url+'&status='+(ok?'saved':duplicate?'duplicate-code':'failed'));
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
  const r=await client.rpc('overback_product_lifecycle',{p_id:id,p_action:action,p_expected_active:expected==='true',p_expected_archive:archive||null});
  if(!r.error&&r.data===outcomes[action])status=outcomes[action]!;
  else if(r.error?.code==='40001')status='visibility-stale';
  else if(r.error?.message==='product_not_ready')status='product-not-ready';
  else if(r.error?.message==='product_has_dependencies'||r.error?.code==='23503')status='product-has-dependencies';
  else if(r.error?.message==='product_archived'||r.error?.message==='product_missing')status='visibility-stale';
 }catch{}
 redirect(url+(action==='restore'?'&active=false':action==='archive'?'&archived=1':'')+'&status='+status);
}
