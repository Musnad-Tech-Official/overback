'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {storePageSlugSchema,idSchema} from '@overback/validation';
import {manageStorePages} from '@overback/api';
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
