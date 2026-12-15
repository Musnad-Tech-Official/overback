'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {storePageSlugSchema,idSchema} from '@overback/validation';
import {loadStorePublicPreferences,saveStorePublicPreferences,manageStorePages} from '@overback/api';
export async function saveStoreInformation(form:FormData){
 if(!hasAuthConfig()||process.env.OVERBACK_STORE_INFORMATION_ENABLED!=='true')redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin'].includes(access.role))redirect('/');
 const slug=storePageSlugSchema.safeParse(form.get('slug')),action=form.get('action');
 if(!slug.success||(action!=='save'&&action!=='publish'&&action!=='unpublish'))redirect('/content/information?result=failed');
 const parseVersion=(value:FormDataEntryValue|null)=>value===''?null:idSchema.parse(value);
 let ok=false;
 try{
  if(action==='save'||form.get('confirmed')==='yes'){
   const rows=await manageStorePages(client,access.userId,{action,slug:slug.data,draft:parseVersion(form.get('draft')),published:parseVersion(form.get('published')),title:String(form.get('title')??''),body:String(form.get('body')??'')});
   const row=rows.find(r=>r.slug===slug.data);ok=!!row&&(action==='save'||(action==='publish'?row.draft_revision===row.published_revision:row.published_revision===null));
  }
 }catch{}
 redirect('/content/information?slug='+slug.data+'&result='+(ok?'saved':'failed'));
}

export async function updateStorePublicPreferences(form:FormData){
 if(!hasAuthConfig()||process.env.OVERBACK_STORE_INFORMATION_ENABLED!=='true'||process.env.OVERBACK_STORE_PUBLIC_PREFERENCES_ENABLED!=='true')redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin'].includes(access.role))redirect('/');
 let ok=false;
 try{
 const current=await loadStorePublicPreferences(client),revision=idSchema.parse(form.get('revision'));
 if(current.revision!==revision)throw Error('stale preferences');
 const action=form.get('action'),order=[...current.page_order];let email=current.contact_email,phone=current.contact_phone;
 if(action==='contacts'){if(form.get('confirmed')!=='yes')throw Error('confirmation required');email=String(form.get('email')??'').trim()||null;phone=String(form.get('phone')??'').trim()||null;}
 else if(action==='up'||action==='down'){const slug=storePageSlugSchema.parse(form.get('page')),i=order.indexOf(slug),j=i+(action==='up'?-1:1);if(i<0||j<0||j>=order.length)throw Error('invalid move');[order[i],order[j]]=[order[j]!,order[i]!];}
 else throw Error('unknown action');
 await saveStorePublicPreferences(client,access.userId,{revision,page_order:order,contact_email:email,contact_phone:phone});ok=true;
 }catch{}
 redirect('/content/information?result='+(ok?'saved':'failed'));
}
