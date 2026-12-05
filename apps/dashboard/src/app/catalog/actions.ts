'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess} from '../../lib/staff-access';
import {canManageCatalog,parseCatalogMutation,sectionOf} from '../../lib/catalog-admin';
export async function saveCatalog(form:FormData){
 const section=sectionOf(form.get('section'));
 const url='/catalog?section='+section;
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageCatalog(access.role))redirect('/');
 const mutation=parseCatalogMutation(form);if(!mutation)redirect(url+'&status=invalid');
 let ok=false;
 try{
  if(mutation.key){
   let query=client.from(mutation.table).update(mutation.values);
   for(const [key,value] of Object.entries(mutation.key))query=query.eq(key,value);
   const result=await query.select().maybeSingle();ok=!result.error&&!!result.data;
  }else{
   const result=await client.from(mutation.table).insert(mutation.values).select().single();ok=!result.error&&!!result.data;
  }
 }catch{/* Report only a generic failure, never server details. */}
 redirect(url+'&status='+(ok?'saved':'failed'));
}
