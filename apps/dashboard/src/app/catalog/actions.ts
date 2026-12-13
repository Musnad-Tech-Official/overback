'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess} from '../../lib/staff-access';
import {canManageCatalog,parseCatalogMutation,sectionOf,validId,tables} from '../../lib/catalog-admin';
export async function saveCatalog(form:FormData){
 const section=sectionOf(form.get('section'));
 const product=String(form.get('return_product')??'');
 const url='/catalog?section='+section+(section==='variants'&&validId(product)?'&product='+product:'');
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageCatalog(access.role))redirect('/');
 const mutation=parseCatalogMutation(form);if(!mutation)redirect(url+'&status=invalid');
 let ok=false,duplicate=false;
 try{
  if(mutation.key){
   let query=client.from(mutation.table).update(mutation.values);
   for(const [key,value] of Object.entries(mutation.key))query=query.eq(key,value);
   const result=await query.select().maybeSingle();ok=!result.error&&!!result.data;duplicate=result.error?.code==='23505';
  }else{
   const result=await client.from(mutation.table).insert(mutation.values).select().single();ok=!result.error&&!!result.data;
  }
 }catch{/* Report only a generic failure, never server details. */}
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
